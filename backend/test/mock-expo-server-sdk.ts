export class Expo {
  static isExpoPushToken(token: string): boolean {
    return (
      typeof token === 'string' &&
      (token.startsWith('ExponentPushToken[') ||
        token.startsWith('ExpoPushToken['))
    );
  }

  chunkPushNotifications(messages: any[]): any[][] {
    return [messages];
  }

  sendPushNotificationsAsync(_messages: any[]): Promise<any[]> {
    return Promise.resolve([]);
  }
}

export type ExpoPushMessage = any;
export default Expo;
