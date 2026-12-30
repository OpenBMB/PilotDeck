// Retain the old wrapper name so a run started before the workflow migration
// can still receive its one allowed retry after this change reaches main.
const isBuild = job => /^(?:build|Desktop assets|Linux|macOS|Windows)(?: \/ |$)/.test(job.name);
const isFailure = job => ['failure', 'timed_out'].includes(job.conclusion);

function eligibleRun(run, repository) {
  return Number.isSafeInteger(run?.id) && run.id > 0
    && run.name === 'Daily Release'
    && run.path === '.github/workflows/release.yml'
    && run.head_repository?.full_name === repository
    && run.head_branch === 'main'
    && ['schedule', 'workflow_dispatch'].includes(run.event)
    && run.status === 'completed' && run.conclusion === 'failure'
    && run.run_attempt === 1;
}

function eligibleJobs(jobs, allocation) {
  // A failed build must be the only reason publishing did not run. In
  // particular, never retry a partially published Release or a user cancellation.
  return jobs.length > 0 && jobs.every(job => job.status === 'completed')
    && jobs.some(job => job.name === 'detect' && job.conclusion === 'success')
    && jobs.some(job => job.name === 'release' && job.conclusion === 'skipped')
    && jobs.some(job => isBuild(job) && (isFailure(job) || job === allocation))
    && jobs.every(job => isBuild(job)
      ? job === allocation || ['success', 'failure', 'timed_out', 'skipped'].includes(job.conclusion)
      : ['success', 'skipped'].includes(job.conclusion));
}

async function retryReleaseBuild({ github, context }) {
  const original = context.payload.workflow_run;
  const repository = `${context.repo.owner}/${context.repo.repo}`;
  const skip = message => ({ retried: false, message });
  if (!eligibleRun(original, repository)) return skip('No retry: only the first failed Daily Release on main is eligible.');

  const params = { ...context.repo, run_id: original.id };
  const jobs = await github.paginate('GET /repos/{owner}/{repo}/actions/runs/{run_id}/attempts/{attempt_number}/jobs', {
    ...params, attempt_number: 1, per_page: 100,
  });
  // GitHub reports an unassigned hosted job as cancelled even though the run failed.
  // Only retry a single such job, never mixed failures or an actual cancellation.
  const [allocation] = jobs.filter(job => job.conclusion === 'cancelled');
  if (!eligibleJobs(jobs, allocation)) return skip('No retry: failure outside builds, multiple cancellations or publishing already ran.');
  if (allocation) {
    if (!isBuild(allocation) || !Number.isSafeInteger(allocation.id) || allocation.runner_id !== 0
      || allocation.steps?.length !== 0 || jobs.some(isFailure)) {
      return skip('No retry: cancelled job or mixed failure.');
    }
    const annotations = await github.paginate('GET /repos/{owner}/{repo}/check-runs/{check_run_id}/annotations', {
      ...context.repo, check_run_id: allocation.id, per_page: 100,
    });
    if (!annotations.some(item => item.annotation_level === 'failure'
      && item.message === 'The job was not acquired by Runner of type hosted even after multiple attempts')) {
      return skip('No retry: no confirmed hosted runner allocation failure.');
    }
  }

  // The completed event can be stale after a manual retry. Check again directly
  // before requesting a rerun; concurrency also serializes duplicate events.
  const { data: latest } = await github.request('GET /repos/{owner}/{repo}/actions/runs/{run_id}', params);
  if (!eligibleRun(latest, repository) || latest.head_sha !== original.head_sha) {
    return skip('No retry: this run has already been retried or its state changed.');
  }

  // GitHub retains successful jobs, detect outputs, source SHA and artifacts.
  // Dependent publishing starts only if all of the retried builds succeed.
  if (allocation) {
    await github.request('POST /repos/{owner}/{repo}/actions/jobs/{job_id}/rerun', {
      ...context.repo, job_id: allocation.id,
    });
    return { retried: true, message: `Requested one retry of unassigned hosted job ${allocation.id} and its dependents.` };
  }
  await github.request('POST /repos/{owner}/{repo}/actions/runs/{run_id}/rerun-failed-jobs', params);
  return {
    retried: true,
    message: `Requested the only automatic build retry for Daily Release run ${original.id}. Successful jobs and release metadata are retained.`,
  };
}

module.exports = { retryReleaseBuild };
