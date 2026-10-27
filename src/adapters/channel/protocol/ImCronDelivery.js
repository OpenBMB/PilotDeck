export function parseChatIdFromSessionKey(sessionKey, channelKey) {
    const prefix = `${channelKey}:chat=`;
    if (!sessionKey?.startsWith(prefix))
        return undefined;
    const suffix = sessionKey.slice(prefix.length);
    const match = suffix.match(/^(.+):(general|s_[0-9a-fA-F-]{36})$/);
    const chatId = match?.[1];
    return chatId ? chatId : undefined;
}
export async function deliverChatCronResult(delivery, channelKey, sendText) {
    if (delivery.originChannelKey && delivery.originChannelKey !== channelKey)
        return false;
    const chatId = parseChatIdFromSessionKey(delivery.originSessionKey ?? delivery.sessionKey, channelKey);
    if (!chatId)
        return false;
    return (await sendText(chatId, delivery.text)) !== false;
}
