import React, { useEffect } from 'react';
import { View, Text, Button } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';

export default function TestNotificationScreen() {
  useEffect(() => {
    const setup = async () => {
      if (Device.isDevice) {
        const { status: existingStatus } = await Notifications.getPermissionsAsync();
        let finalStatus = existingStatus;

        if (existingStatus !== 'granted') {
          const { status } = await Notifications.requestPermissionsAsync();
          finalStatus = status;
        }

        if (finalStatus !== 'granted') {
          alert('Failed to get push token for notifications!');
          return;
        }

        console.log("✅ Notification permissions granted.");
      } else {
        alert('Must use physical device');
      }

      Notifications.addNotificationReceivedListener(notification => {
        console.log("📬 Notification received:", notification);
      });
    };

    setup();
  }, []);

  const triggerNotification = async () => {
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: '🧪 Test Notification',
        body: 'You should see this after 10 seconds.',
      },
      trigger: { seconds: 10 },
    });

    console.log('🔔 Scheduled notification with ID:', id);
  };

  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
      <Text>Test Notification Screen</Text>
      <Button title="Send Test Notification" onPress={triggerNotification} />
    </View>
  );
}
