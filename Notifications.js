import * as Notifications from 'expo-notifications';
import { Platform, Alert } from 'react-native';

let lastScheduledTime = 0; // global marker to suppress early triggers
export async function scheduleNotification(bus) {
  if (!bus?.EstimatedArrival) {
    console.warn("❌ Missing EstimatedArrival:", bus);
    Alert.alert("Can't Set Reminder", "No arrival time available for this bus.");
    return;
  }

  const arrival = new Date(bus.EstimatedArrival).getTime();
  const now = Date.now();
  const seconds = Math.floor((arrival - now) / 1000) - 60; // schedule 1 min before
  
  // More lenient minimum time for testing
  const clampedSeconds = Math.max(5, seconds); 

  if (clampedSeconds < 5) {
    console.warn("🚫 Too close to arrival, skipping scheduling");
    Alert.alert("Too Late", "Bus is arriving too soon to set a reminder.");
    return;
  }

  console.log(`⏳ Scheduling in ${clampedSeconds}s for Bus ${bus.ServiceNo}`);
  console.log(`🕒 Will trigger at: ${new Date(now + clampedSeconds * 1000).toLocaleTimeString()}`);

  try {
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: `🚌 Bus ${bus.ServiceNo || '??'} arriving soon!`,
        body: `Get ready to board at ${bus.StopDescription || 'your stop'}`,
        sound: 'default',
      },
      trigger: {
        seconds: clampedSeconds,
        channelId: 'bus-alerts',
      },
    });

    console.log("✅ Notification scheduled with ID:", id);
    Alert.alert("Reminder Set", `You'll be alerted 1 min before Bus ${bus.ServiceNo} arrives.`);
    return id;
  } catch (err) {
    console.error("❌ Failed to schedule:", err);
    Alert.alert("Error", "Could not schedule this notification.");
  }
}

export async function cancelNotification(id) {
  try {
    await Notifications.cancelScheduledNotificationAsync(id);
    console.log("❌ Cancelled notification:", id);
    Alert.alert("Reminder Cancelled", "Bus reminder has been removed.");
  } catch (err) {
    console.error("❌ Cancel error:", err);
  }
}

export async function registerForPushNotificationsAsync() {
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('bus-alerts', {
        name: 'Bus Alerts',
        importance: Notifications.AndroidImportance.HIGH,
        sound: 'default',
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#FF231F7C',
      });
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      Alert.alert("Permission Needed", "Enable notifications to receive bus alerts.");
      return;
    }

    console.log("✅ Notification permissions granted.");
  } catch (err) {
    console.error("❌ Error setting up notifications:", err);
  }
}
