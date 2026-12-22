// The Gateway sends workspace activity and some conflicts as display text. Translate only
// known messages so paths, Git output and other diagnostics stay intact.
const messageKeys = new Map([
  ['正在修改项目文件', 'activity.editing'],
  ['正在写入项目文件', 'activity.writing'],
  ['等待后台写任务结束', 'activity.background'],
  ['等待项目命令执行完成', 'activity.command'],
  ['review.failed', 'failed'],
  ['review.selectProject', 'selectProject'],
  ['review.git.readError', 'git.readError'],
  ['Git operation failed', 'git.readError'],
  ['Files changed after review. Refresh before staging.', 'errors.filesChanged'],
  ['The staging area changed. Refresh and review it before committing.', 'errors.indexChanged'],
  ['Refresh and review the staging area before committing.', 'errors.checkIndex'],
  ['The repository is being modified. Stop active turns and background tasks before operating Git.', 'errors.gitBusy'],
  ['Configure a remote repository before pushing.', 'errors.noRemote'],
  ['Enter a valid remote URL.', 'errors.remoteUrl'],
  ['Use an HTTPS or SSH remote URL.', 'errors.remoteProtocol'],
  ['Restore preview expired. Review the current files again.', 'errors.expired'],
  ['The project branch changed after the preview. Review it again.', 'errors.branchChanged'],
  ['The conversation changed after the preview. Review the restore again.', 'errors.conversationChanged'],
  ['The conversation is busy.', 'errors.busy'],
  ['The conversation is running. Stop this turn before restoring its history.', 'errors.running'],
  ['This turn is not on the active conversation branch.', 'errors.previousBranch'],
]);

export function reviewMessage(message: string, t: (key: string, options?: { path: string }) => string) {
  const key = messageKeys.get(message);
  if (key) return t(key);
  const changed = /^(.+) changed after the preview\. Review it again\.$/s.exec(message);
  if (changed) return t('errors.fileChanged', { path: changed[1] });
  const during = /^(.+) changed during restore\.$/s.exec(message);
  return during ? t('errors.duringRestore', { path: during[1] }) : message;
}
