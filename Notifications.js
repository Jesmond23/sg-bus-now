// Notifications.js
import * as Notifications from 'expo-notifications';
import { Platform, Alert } from 'react-native';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Device from 'expo-device';

// Foreground behavior
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function registerForPushNotificationsAsync() {
  try {
    if (Platform.OS === 'android') {
      // Main alert channel (high importance)
      await Notifications.setNotificationChannelAsync('bus-alerts', {
        name: 'Bus Alerts',
        importance: Notifications.AndroidImportance.HIGH,
        sound: 'default',
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#FF231F7C',
      });

      // Nudge channel (low importance, silent)
      await Notifications.setNotificationChannelAsync('bus-nudges', {
        name: 'Bus Nudges',
        importance: Notifications.AndroidImportance.LOW,
        sound: null,
        vibrationPattern: [],
      });
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') {
      Alert.alert('Permission Needed', 'Enable notifications to receive bus alerts.');
      return;
    }
    console.log('✅ Notification permissions granted.');
  } catch (err) {
    console.error('❌ Error setting up notifications:', err);
  }
}

/** Open “Alarms & reminders” so user can Allow exact alarms */
export async function ensureExactAlarmEnabled() {
  if (Platform.OS !== 'android') return;
  try {
    await IntentLauncher.startActivityAsync('android.settings.REQUEST_SCHEDULE_EXACT_ALARM');
  } catch (e) {
    console.warn('Exact alarm settings screen not available:', e);
  }
}

/** Open Battery Optimization so user can set app to Unrestricted / Not optimized */
export async function openBatteryOptimizationSettings() {
  if (Platform.OS !== 'android') return;
  try {
    await IntentLauncher.startActivityAsync('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS');
  } catch (e) {
    console.warn('Battery optimization settings not available:', e);
  }
}

/** Decide if we should add a backup main alarm */
function shouldUseBackup(secondsBeforeMain) {
  // Use backup for long waits (>= 9 minutes)
  const longWait = secondsBeforeMain >= 9 * 60;

  // Also enable for OEMs that are commonly aggressive with Doze/App Standby
  const m = (Device.manufacturer || '').toLowerCase();
  const oemsNeedingHelp = ['samsung', 'xiaomi', 'redmi', 'oppo', 'vivo', 'oneplus'];
  const oemNeedsHelp = oemsNeedingHelp.some(x => m.includes(x));

  return longWait || oemNeedsHelp;
}

// Silent, low-importance nudge after `seconds` from now
async function scheduleNudge(seconds, serviceNo) {
  const secs = Math.max(1, Math.floor(Number(seconds) || 0));
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: '⏳ Bus reminder armed',
        body: serviceNo ? `We’ll alert you 1 minute before Bus ${serviceNo}.` : 'Reminder armed.',
        sound: null,
        autoDismiss: true,
      },
      trigger: {
        type: 'timeInterval',
        seconds: secs,
        repeats: false,
        channelId: 'bus-nudges',
      },
    });
    console.log(`✅ Nudge scheduled in ${secs}s`);
  } catch (e) {
    console.warn('⚠️ Nudge schedule failed:', e);
  }
}

export async function scheduleNotification(bus) {
  if (!bus?.EstimatedArrival || typeof bus.EstimatedArrival !== 'string') {
    Alert.alert("Can't Set Reminder", 'No arrival time available for this bus.');
    return;
  }

  const arrivalMs = new Date(bus.EstimatedArrival).getTime();
  const nowMs = Date.now();
  if (Number.isNaN(arrivalMs)) {
    Alert.alert('Error', 'The bus time format looks invalid.');
    return;
  }

  const secondsUntilArrival = Math.floor((arrivalMs - nowMs) / 1000);
  const secondsBeforeMain = secondsUntilArrival - 60; // fire 1 minute before

  console.log('🧭', { nowMs, arrivalMs, secondsUntilArrival, secondsBeforeMain });

  if (secondsUntilArrival <= 0) {
    Alert.alert('Too Late', 'That bus is already due/past.');
    return;
  }
  if (secondsBeforeMain < 10) {
    Alert.alert('Too Late', 'Bus is arriving too soon to set a reminder.');
    return;
  }

  // Multi‑nudges (seconds BEFORE the main alert)
  const offsetsBeforeMain = [900, 720, 600, 480, 300, 120, 90, 30]; // 15m,12m,10m,8m,5m,2m,90s,30s
  for (const offset of offsetsBeforeMain) {
    const nudgeDelayFromNow = secondsBeforeMain - offset;
    if (nudgeDelayFromNow > 5) {
      await scheduleNudge(nudgeDelayFromNow, bus.ServiceNo);
    }
  }

  // Main exact‑time alert
  const mainDate = new Date(nowMs + secondsBeforeMain * 1000);
  console.log(`⏳ Scheduling main in ${secondsBeforeMain}s for Bus ${bus.ServiceNo}`);
  console.log(`🕒 Main will trigger at: ${mainDate.toString()}`);

  try {
    const mainId = await Notifications.scheduleNotificationAsync({
      content: {
        title: `🚌 Bus ${bus.ServiceNo || '??'} arriving soon!`,
        body: `Get ready to board at ${bus.StopDescription || 'your stop'}`,
        sound: 'default',
      },
      trigger: {
        type: 'date',
        date: mainDate,
        channelId: 'bus-alerts',
      },
    });

    // Conditional backup (silent) — only for long waits / tricky OEMs
    if (shouldUseBackup(secondsBeforeMain)) {
      try {
        const backupId = await Notifications.scheduleNotificationAsync({
          content: {
            title: `🚌 Bus ${bus.ServiceNo || '??'} arriving soon!`,
            body: `Get ready to board at ${bus.StopDescription || 'your stop'}`,
            sound: null, // keep backup quiet to reduce annoyance if both fire
          },
          trigger: {
            type: 'timeInterval',
            seconds: Math.max(1, secondsBeforeMain),
            repeats: false,
            channelId: 'bus-alerts',
          },
        });
        console.log('🛟 Scheduled backup with ID:', backupId);
      } catch (e) {
        console.warn('Backup schedule failed:', e);
      }
    }

    console.log('✅ Scheduled main with ID:', mainId);

    // Optional: inspect what’s scheduled
    const all = await Notifications.getAllScheduledNotificationsAsync();
    console.log('📝 Currently scheduled:', JSON.stringify(all, null, 2));

    Alert.alert('Reminder Set', `You’ll be alerted 1 min before Bus ${bus.ServiceNo} arrives.`);
    return mainId;
  } catch (err) {
    console.error('❌ Failed to schedule:', err);
    Alert.alert('Error', 'Could not schedule this notification.');
  }
}

export async function cancelNotification(id) {
  try {
    await Notifications.cancelScheduledNotificationAsync(id);
    console.log('❌ Cancelled notification:', id);
    Alert.alert('Reminder Cancelled', 'Bus reminder has been removed.');
  } catch (err) {
    console.error('❌ Cancel error:', err);
  }
}
