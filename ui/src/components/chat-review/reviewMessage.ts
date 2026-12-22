// Workspace leases currently carry display text from the Gateway. Translate only
// known messages so paths, Git output and other diagnostics stay intact.
const messageKeys = new Map([
  ['正在修改项目文件', 'activity.editing'],
  ['正在写入项目文件', 'activity.writing'],
  ['等待后台写任务结束', 'activity.background'],
  ['等待项目命令执行完成', 'activity.command'],
  ['review.failed', 'failed'],
  ['review.selectProject', 'selectProject'],
  ['review.git.readError', 'git.readError'],
]);

export function reviewMessage(message: string, t: (key: string) => string) {
  const key = messageKeys.get(message);
  return key ? t(key) : message;
}
