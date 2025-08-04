import {
  Text,
  View,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  Image, Button, TouchableOpacity, Animated, Modal, Dimensions
} from 'react-native';
import React, { useState, useEffect, useRef, memo, useContext, useCallback } from 'react';
import { PanResponder } from 'react-native';
import { findNodeHandle } from 'react-native';

import {useTheme} from './ThemeContext';

import { scheduleNotification } from './Notifications';

import DonationModal from './DonationModal';
const heartIcon = require('./assets/icons/hearts.png');
//Favorites persist across different page
import { FavoriteContext } from './FavoriteContext';

import { useFocusEffect } from '@react-navigation/native';

import LTA_API_Key from './apikey';
import * as Location from 'expo-location';

//Pin points bus stop and buses and bus route
import MapView, { Marker, Polyline, Callout, Circle } from 'react-native-maps';
import { AnimatedRegion } from 'react-native-maps';
import { Picker } from '@react-native-picker/picker';

//Save state of pin point display
import AsyncStorage from '@react-native-async-storage/async-storage';

//Push notifications
import { registerForPushNotificationsAsync } from './Notifications';

//Search bar
import Autocomplete from 'react-native-autocomplete-input';

import { SafeAreaView } from 'react-native-safe-area-context';

import { Platform, StatusBar } from 'react-native';

//Bus icon
import SingleDeckIcon from './assets/icons/single_deck.png';
import DoubleDeckIcon from './assets/icons/double_deck.png';
import BendyBusIcon from './assets/icons/bendy_bus.png';

//Navigation
import { useNavigation } from '@react-navigation/native';

import { Ionicons } from '@expo/vector-icons';

import * as Haptics from 'expo-haptics';

//Animation for loading
import { Video } from 'expo-av';

import { LayoutAnimation, UIManager} from 'react-native';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

// const ROUTES_JSON_URL = 'https://raw.githubusercontent.com/Jesmond23/sg-bus-data/main/routes.json';
const GEOJSON_URL = 'https://raw.githubusercontent.com/Jesmond23/sg-bus-data/main/routes.json';


let cachedRouteGeoJSON = null;
// Add this after loading the GeoJSON to see all available routes
const loadRouteGeoJSON = async () => {
  if (!cachedRouteGeoJSON) {
    const response = await fetch(GEOJSON_URL);
    const data = await response.json();
    
    // Get all unique service numbers
    const availableRoutes = [...new Set(data.features?.map(f => f.properties.ServiceNo))].sort();
    console.log("🚌 Available routes in GeoJSON:", availableRoutes);
    
    cachedRouteGeoJSON = data;
    console.log("✅ Loaded GeoJSON:", data.features?.length);
  }
  return cachedRouteGeoJSON;
};

// console.log("🧭 Loaded GeoJSON routes:", routeGeoJSON.features?.length);


//Border color for individual cards for bus serivce

const getBorderColor = (load) => {
  switch (load) {
    case 'SEA':
      return 'green'; // Seats Available
    case 'SDA':
      return 'orange'; // Standing Available
    case 'LSD':
      return 'red'; // Limited Standing / Crowded
    default:
      return 'gray'; // Unknown
  }
};


const getLoadWidth = (load) => {
    switch (load) {
      case 'SEA': return '25%';
      case 'SDA': return '60%';
      case 'LSD': return '100%';
      default: return '0%';
    }
  };
  

const getMinutesFromNow = (timestamp) => {
  if (!timestamp) return 0; // Changed from 'N/A' to 0 for animation compatibility
  const arrival = new Date(timestamp).getTime();
  const now = Date.now();
  const diffInMs = arrival - now;
  const diffInMin = Math.max(0, Math.floor(diffInMs / 60000));
  return diffInMin;
};


  const isInSingapore = (lat, lng) => {
    return lat >= 1.16 && lat <= 1.47 && lng >= 103.6 && lng <= 104.0;
  };

const BusIcon = ({ type, load }) => {
  const icon =
    type === 'SD' ? SingleDeckIcon :
    type === 'DD' ? DoubleDeckIcon :
    type === 'BD' ? BendyBusIcon :
    null;

  

  if (!icon) return null;

  return (
    <View style={{ 

      padding: 4, 
      alignItems: 'center', 
      justifyContent: 'center',
      marginVertical: 4,
    }}>
      <Image source={icon} style={{ width: 40, height: 40, resizeMode: 'contain' }} />
    </View>
  );
};
const RouteStopsDisplay = ({ stops,
  selectedStop,
  onSelectStop,
  flatListRef,
  filteredStops,
  filteredServices,
  handleSelectService,
  textColor,
   darkMode  }) => {
  if (!stops || stops.length === 0) {
    return (
      <View style={[styles.routeContainer, { backgroundColor: darkMode ? '#2d1e25' : 'white' }]}>

        <Text style={[styles.noRouteText, { color : textColor }]}>No route data available</Text>
      </View>
    );
  }

  return (
 <View style={[styles.routeContainer, { backgroundColor: darkMode ? '#2d1e25' : 'white' }]}>
 <View style={{
    backgroundColor: darkMode ? '#3a2e33' : '#f0f0f0',
    padding: 10,
    borderRadius: 10,
    marginBottom: 10
  }}>
    <Text style={[styles.routeHeader, { color : textColor }]}>
      Route to: {stops.length}. {stops[stops.length - 1]?.Description || 'Destination Unknown'} (Direction {stops[0]?.Direction})
    </Text>
    <Text style={[styles.routeSubHeader, { color : textColor }]}>
      {stops.length} stops
    </Text>
    </View>

    <FlatList
     ref={flatListRef}
     data={
  (filteredStops.length > 0 || filteredServices.length > 0)
    ? [
        ...filteredStops,
        ...filteredServices.map(svc => ({ type: 'service', ServiceNo: svc }))
      ]
    : stops
}
      keyExtractor={(item, index) =>
        item.BusStopCode ? `${item.BusStopCode}-${index}` : `svc-${item.ServiceNo}-${index}`
      }
      renderItem={({ item, index }) => {
        if (item.type === 'service') {
          return (
            <TouchableOpacity
              onPress={() => handleSelectService(item.ServiceNo)}
              style={styles.stopItem}
            >
              <Text style={[styles.stopName, { color : textColor }]}>🚌 View Route for Service {item.ServiceNo}</Text>
            </TouchableOpacity>
          );
        }

        const isCurrent = item.BusStopCode === selectedStop?.BusStopCode;
        const hasCoords = item.Latitude && item.Longitude;
        
        // Use array index + 1 for stop numbering
        const stopNumber = index + 1;

        return (
          <TouchableOpacity
           onPress={() => hasCoords && onSelectStop(item)}
              style={[
    styles.stopItem, // Static base layout (e.g., padding, radius)

    {
      backgroundColor: darkMode ? '#1c1c1e' : '#fff',
      borderColor: darkMode ? '#333' : '#ddd',
      borderWidth: 1,
      borderBottomColor: darkMode ? '#333' : '#eee',
    },

    isCurrent && {
      backgroundColor: darkMode ? '#4b4453' : '#e3f2fd',
      borderLeftWidth: 4,
      borderLeftColor: darkMode ? '#b388ff' : '#2196f3',
    },

    !hasCoords && styles.disabledStop,
  ]}
          >
            <View style={styles.stopInfo}>
              <Text style={[styles.stopNumber, { color : textColor }]}>{stopNumber}</Text>
              <View style={styles.stopDetails}>
                <Text style={[styles.stopName, isCurrent && styles.currentStopText, { color: textColor }]}>
                  {item.Description}
                </Text>
                <Text style={[styles.stopCode, {color: textColor } ]}>
                  {item.BusStopCode} • {item.RoadName}
                </Text>
              </View>
            </View>
            {isCurrent && <Text style={styles.currentIndicator}>📍</Text>}
            {!hasCoords && <Text style={[styles.noLocationIcon, { color : textColor }]}>❌</Text>}
          </TouchableOpacity>
        );
      }}
       getItemLayout={(data, index) => ({
    length: 80, // Adjust to match actual height of each row
    offset: 80 * index,
    index,
  })}
      showsVerticalScrollIndicator={true}
      style={styles.routeList}
    />
  </View>
);
}



//Fetch bus route
const LTA_JSON_URL = "https://raw.githubusercontent.com/Jesmond23/sg-bus-data/main/bus_routes.json";

let cachedRoutes = null;

const ROUTES_JSON_URL = 'https://raw.githubusercontent.com/Jesmond23/sg-bus-data/main/bus_routes.json';

const fetchBusRoute = async (serviceNo) => {
  try {
    if (!cachedRoutes) {
      const response = await fetch(ROUTES_JSON_URL);
      const data = await response.json();

      if (!Array.isArray(data)) {
        throw new Error("Expected array in route data file");
      }

      cachedRoutes = data;
      console.log("📦 Cached bus routes loaded:", cachedRoutes.length);
    }

    const matchingRoutes = cachedRoutes
      .filter(r => r.ServiceNo === serviceNo)
      .sort((a, b) => a.StopSequence - b.StopSequence);

    console.log(`📍 Found ${matchingRoutes.length} stops for route ${serviceNo}`);
    return matchingRoutes;
  } catch (err) {
    console.error("❌ Failed to fetch cached route for", serviceNo, err);
    return [];
  }
};


// const fetchBusRoute = async (serviceNo) => {
//   try {
//     // Only load the full route file once
//     if (!cachedRoutes) {
//       const response = await fetch(ROUTES_JSON_URL);
//       const data = await response.json();
//       cachedRoutes = data;
//       console.log("📦 Cached bus routes loaded:", cachedRoutes.length);
//     }

//     // Filter by service number
//     const matchingRoutes = cachedRoutes
//       .filter(r => r.ServiceNo === serviceNo)
//       .sort((a, b) => a.StopSequence - b.StopSequence);

//     return matchingRoutes;
//   } catch (err) {
//     console.error("❌ Failed to fetch cached route for", serviceNo, err);
//     return [];
//   }
// };

import pinOffIcon from './assets/pin-off.png';
import pinOnIcon from './assets/pin-on.png';

import { 
  cancelNotification, 
  testNotification  // Add this import
} from './Notifications'; // Adjust path as needed

export default function HomeScreen() {
  const [busArrival, setBusArrival] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [nearestStop, setNearestStop] = useState(null);
  const [showBusMarker, setShowBusMarker] = useState(false);
  const [userLocation, setUserLocation] = useState(null);
  const [busStops, setBusStops] = useState([]);
  const [selectedStop, setSelectedStop] = useState(null);
  const [nearbyStops, setNearbyStops] = useState([]);

const [showDonation, setShowDonation] = useState(false);
//Show bus stops where map is currently
const [mapRegion, setMapRegion] = useState(null);

const [shouldScrollToSelectedStop, setShouldScrollToSelectedStop] = useState(false);
const [flatListReady, setFlatListReady] = useState(false);

useEffect(() => {
  const setupNotifications = async () => {
    await registerForPushNotificationsAsync();
    
    // Ensure channel is created
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('bus-alerts', {
        name: 'Bus Alerts',
        importance: Notifications.AndroidImportance.HIGH,
        sound: 'default',
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#FF231F7C',
      });
    }
  };
  
  setupNotifications();
}, []);

useEffect(() => {
  let lastScheduledTime = 0; // Move this here
  
  // Handle notifications when app is in foreground
  const subscription1 = Notifications.addNotificationReceivedListener(notification => {
    console.log('📨 Notification received:', notification);
    
    const now = Date.now();
    if (now - lastScheduledTime < 3000) {
      console.log("⚠️ Suppressing early trigger popup");
      return;
    }

    const { title, body } = notification.request.content;
    Alert.alert(title || "Bus Reminder", body || "");
  });

  // Handle notification responses (when user taps notification)
  const subscription2 = Notifications.addNotificationResponseReceivedListener(response => {
    console.log('👆 Notification tapped:', response);
  });

  return () => {
    subscription1.remove();
    subscription2.remove();
  };
}, []);

//Alert for bus arrival
const [activeReminders, setActiveReminders] = useState({});


const toggleReminder = (bus) => {
  const arrivalTime = bus.EstimatedArrival;
  if (!arrivalTime) return;

  if (activeReminders[arrivalTime]) {
    // Remove reminder (optional: cancel scheduled one if you implement cancellation)
    const updated = { ...activeReminders };
    delete updated[arrivalTime];
    setActiveReminders(updated);
  } else {
    scheduleNotification(bus);
    setActiveReminders({
      ...activeReminders,
      [arrivalTime]: true,
    });
  }
};

 const renderBusArrival = (
    bus,
    label = '',
    isClickable = false,
    onPress,
    textColor = 'black',
    darkMode = false
  ) => {
    if (!bus) return null;

    const loadColor = getBorderColor(bus.Load);

    const content = (
      <View style={[
        styles.busSegment,
        {
          borderColor: loadColor,
          backgroundColor: darkMode ? '#2a2326' : 'white',
        },
      ]}>
        <Text style={[styles.timeLabel, { color: textColor }]}>{label}</Text>
        <BusIcon type={bus.Type} load={bus.Load} />
        <Text style={[styles.timing, { color: textColor }]}>
          {getMinutesFromNow(bus.EstimatedArrival)} min
        </Text>

     <Ionicons
  name={activeReminders[bus.EstimatedArrival]?.id ? 'notifications' : 'notifications-outline'}
  size={20}
  color={activeReminders[bus.EstimatedArrival]?.id ? 'gold' : textColor}
  onPress={async () => {
    const arrivalKey = bus.EstimatedArrival;

    if (activeReminders[arrivalKey]?.id) {
      await cancelNotification(activeReminders[arrivalKey].id);
      setActiveReminders(prev => {
        const updated = { ...prev };
        delete updated[arrivalKey];
        return updated;
      });
    } else {
      const id = await scheduleNotification({
        ...bus,
        ServiceNo: bus.ServiceNo || '',
        StopDescription: selectedStop?.Description || '',
      });

      if (id) {
        setActiveReminders(prev => ({
          ...prev,
          [arrivalKey]: { id, bus },
        }));
      }
    }
  }}
  style={{ marginTop: 4 }}
/>



        <View style={{
          width: '60%',
          height: 6,
          backgroundColor: '#ccc',
          borderRadius: 4,
          marginTop: 2,
          marginBottom: 4,
          alignSelf: 'center',
          overflow: 'hidden',
        }}>
          <View style={{
            width: getLoadWidth(bus.Load),
            height: '100%',
            backgroundColor: loadColor,
            borderRadius: 4,
          }} />
        </View>

        {bus.Feature === 'WAB' && (
          <Text style={[styles.access, { color: textColor }]}>♿</Text>
        )}
      </View>
    );

    return isClickable ? (
      <TouchableOpacity onPress={onPress}>{content}</TouchableOpacity>
    ) : content;
  };

const BusServiceCard = memo(({ service, onSelect, onViewRoute, textColor, expandedCardColor, serviceHeaderColor, serviceTextColor, darkMode }) => (
  <View style={[styles.busCardGroup, { backgroundColor : expandedCardColor }]}>
 <TouchableOpacity onPress={() => onViewRoute(service.ServiceNo)}>
<View style={[styles.serviceHeader, { backgroundColor: serviceHeaderColor }]}>
  <Text style={[styles.serviceNo, { color: serviceTextColor }]}> Service {service.ServiceNo}</Text>
  <Text style={[styles.serviceLink, { color: serviceTextColor }]}>View Route</Text>
</View>
</TouchableOpacity>
    <View style={styles.arrivalRow}>
  {renderBusArrival({ ...service.NextBus, ServiceNo: service.ServiceNo }, '1st', true, () => onSelect({ ...service.NextBus, ServiceNo: service.ServiceNo }), textColor, darkMode)}
{renderBusArrival({ ...service.NextBus2, ServiceNo: service.ServiceNo }, '2nd', true, () => onSelect({ ...service.NextBus2, ServiceNo: service.ServiceNo }), textColor, darkMode)}
{renderBusArrival({ ...service.NextBus3, ServiceNo: service.ServiceNo }, '3rd', true, () => onSelect({ ...service.NextBus3, ServiceNo: service.ServiceNo }), textColor, darkMode)}



    </View>
  </View>
), (prev, next) => {
  const s1 = prev.service;
  const s2 = next.service;

  return (
    s1.ServiceNo === s2.ServiceNo &&
    s1.NextBus?.EstimatedArrival === s2.NextBus?.EstimatedArrival &&
    s1.NextBus2?.EstimatedArrival === s2.NextBus2?.EstimatedArrival &&
    s1.NextBus3?.EstimatedArrival === s2.NextBus3?.EstimatedArrival
  );
});
//Theme 
const { darkMode } = useTheme();
const backgroundColor = darkMode ? 'black' : 'white';
const textColor = darkMode ? 'white' : 'black';


const expandedCardColor = darkMode ? '#2d1e25' : '#f5f5f5';
const serviceHeaderColor = darkMode ? '#3a3a3a' : '#e6f0ff';

const serviceTextColor = darkMode ? '#ccc' : 'black';

const stopRefs = useRef({});
const scrollToStop = (stop) => {
  const index = nearbyStops.findIndex(
    (s) => s.BusStopCode === stop.BusStopCode
  );

  if (index !== -1 && nearbyListRef.current?.scrollToIndex) {
    // First scroll attempt
    nearbyListRef.current.scrollToIndex({
      index,
      animated: true,
      viewPosition: 0,
      viewOffset: 20, // Small offset to ensure movement
    });

    // Second scroll attempt after layout settles
    setTimeout(() => {
      if (nearbyListRef.current?.scrollToIndex) {
        nearbyListRef.current.scrollToIndex({
          index,
          animated: true,
          viewPosition: 0,
        });
      }
    }, 100);

    setHighlightedStopCode(stop.BusStopCode);
    setTimeout(() => setHighlightedStopCode(null), 1500);
    setShouldScrollToSelectedStop(false);
  }
};

const [initialLoading, setInitialLoading] = useState(true); // ← new


const [highlightedStopCode, setHighlightedStopCode] = useState(null);
useEffect(() => {
  const initApp = async () => {
    const MIN_LOAD_DURATION = 2000;
    const start = Date.now();
    let fatalError = null;

    try {
const allStops = await fetchAllBusStops();
await initializeLocation(allStops); // Pass explicitly
    } catch (err) {
      console.warn("❌ Initialization failed:", err.message);
      fatalError = err.message;
    }

    const elapsed = Date.now() - start;
    const waitTime = Math.max(0, MIN_LOAD_DURATION - elapsed);

    setTimeout(() => {
      if (fatalError) setError(fatalError);
      setInitialLoading(false);
    }, waitTime);
  };

  initApp();
}, []);



useEffect(() => {
  if (userLocation && !mapRegion) {
    setMapRegion({
      latitude: userLocation.latitude,
      longitude: userLocation.longitude,
      latitudeDelta: 0.005,  // default zoomed in
      longitudeDelta: 0.005,
    });
  }
}, [userLocation]);

//Animate route view
  const screenHeight = Dimensions.get('window').height;
const slideAnim = useRef(new Animated.Value(screenHeight)).current;

//Swipe gesture to close route view

const panResponder = useRef(
  PanResponder.create({
    onMoveShouldSetPanResponder: (_, gestureState) => {
      return gestureState.dy > 10; // begin pan on downward gesture
    },
    onPanResponderMove: (_, gestureState) => {
      if (gestureState.dy > 0) {
        slideAnim.setValue(screenHeight * 0.6 + gestureState.dy);
      }
    },
    onPanResponderRelease: (_, gestureState) => {
      if (gestureState.dy > 100) {
        closeRouteView(); // 👈 Your swipe-down close logic
      } else {
        Animated.spring(slideAnim, {
          toValue: screenHeight * 0.4,
          useNativeDriver: false,
        }).start();
      }
    },
  })
).current;
const closeRouteView = () => {
  Animated.timing(slideAnim, {
    toValue: screenHeight,
    duration: 300,
    useNativeDriver: false,
  }).start(() => {
    setViewingRoute(false);
    setRouteStops([]);
    setRouteCoords([]);
    setViewingService(null);

    setSelectedStop(null); // ✅ Reset selected stop

    setTimeout(() => {
      setShouldScrollToSelectedStop(false); // ✅ skip scroll trigger
    }, 200);
  });
};
useEffect(() => {
  if (
    shouldScrollToSelectedStop &&
    flatListReady &&
    selectedStop &&
    nearbyListRef.current
  ) {
    const index = nearbyStops.findIndex(
      (s) => s.BusStopCode === selectedStop.BusStopCode
    );

    if (index !== -1 && index < nearbyStops.length) {
      handleSelectStop(selectedStop); // Expand first

      setTimeout(() => {
        nearbyListRef.current?.scrollToIndex({
          index,
          animated: true,
          viewPosition: 0,
        });

        setHighlightedStopCode(selectedStop.BusStopCode);
        setTimeout(() => setHighlightedStopCode(null), 1500);

        setShouldScrollToSelectedStop(false);
        setFlatListReady(false);
      }, 300);
    }
  }
}, [shouldScrollToSelectedStop, flatListReady, nearbyStops, selectedStop]);



const fadeAnim = useRef(new Animated.Value(0)).current;

useEffect(() => {
  if (loading) {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 200,
      useNativeDriver: true,
    }).start();
  } else {
    Animated.timing(fadeAnim, {
      toValue: 0,
      duration: 200,
      useNativeDriver: true,
    }).start();
  }
}, [loading]);


//Search for bus services
useEffect(() => {
  const preloadRoutes = async () => {
    if (!cachedRoutes) {
      try {
        const response = await fetch(ROUTES_JSON_URL);
        const data = await response.json();
        cachedRoutes = Array.isArray(data) ? data : data.routes;
        console.log("✅ Preloaded cachedRoutes:", cachedRoutes.length);
      } catch (err) {
        console.error("❌ Failed to preload cachedRoutes:", err);
      }
    }
  };

  preloadRoutes();
}, []);


  // Initialize busLocation as null, will be set dynamically
const [busLocations, setBusLocations] = useState({});


  // Nearby bus stops from current location
  const getNearbyBusStops = (lat, lng, allStops, radius = 1000) => {
    return allStops.filter((stop) => {
      const dist = getDistance(lat, lng, stop.Latitude, stop.Longitude);
      return dist <= radius;
    });
  };

  //Nearby bus stops
  const [showNearbyPins, setShowNearbyPins] = useState(false);

//Bus routes and bus stops
  const [routeStops, setRouteStops] = useState([]);
const [viewingRoute, setViewingRoute] = useState(false);

const [routeCoords, setRouteCoords] = useState([]);


//Favourite button
const [favoriteStops, setFavoriteStops] = useState([]);

// useEffect(()=>{
//   const loadFavorites = async ()=>{
//     const stored = JSON.parse(await AsyncStorage.getItem('favorites')) || [];
//     setFavoriteStops(stored);
//   };

//   loadFavorites();
// },[]);


// const toggleFavorite = async (busStopCode) => {
//   let updated = [...favoriteStops];
//   const isFav = updated.includes(busStopCode);

//   if (isFav) {
//     updated = updated.filter(code => code !== busStopCode);
//   } else {
//     updated.push(busStopCode);
//   }

//   await AsyncStorage.setItem('favorites', JSON.stringify(updated));
//   setFavoriteStops(updated);
// };


const [lastUpdated, setLastUpdated] = useState(null);

//Favorites persist across different pages
const { favorites, toggleFavorite } = useContext(FavoriteContext);


//Expansion Animation and heart bounce
const nearbyListRef = useRef(null);
const scaleAnims = useRef({});

useFocusEffect(
  useCallback(() => {
    const loadFavorites = async () => {
      const stored = JSON.parse(await AsyncStorage.getItem('favorites')) || [];
      setFavoriteStops(stored);
    };
    loadFavorites();
  }, []) // no need to depend on favorites — this ensures it always runs on focus
);
//Pop up modal for nearby stops

const [showStopSelector, setShowStopSelector] = useState(false);


//Fetch bus arrival for multiple stops
const [multiStopArrivals, setMultiStopArrivals] = useState({});

const [expandedStopCode, setExpandedStopCode] = useState(null);


const [viewingService, setViewingService] = useState(null);


const [filteredServices, setFilteredServices] = useState([]);

const [filteredStops, setFilteredStops] = useState([]);

const fetchArrivalsForNearbyStops = async (stops) => {
  const fetchPromises = stops.slice(0, 15).map(async (stop) => {
    try {
      const res = await fetch(
        `https://datamall2.mytransport.sg/ltaodataservice/v3/BusArrival?BusStopCode=${stop.BusStopCode}`,
        {
          headers: {
            AccountKey: LTA_API_Key,
            accept: 'application/json',
          },
        }
      );
      const data = await res.json();
      return { code: stop.BusStopCode, data: data.Services || [] };
    } catch (err) {
      console.warn(`❌ Failed for ${stop.BusStopCode}`, err);
      return { code: stop.BusStopCode, data: [] };
    }
  });

  const results = await Promise.all(fetchPromises);
  const arrivalMap = {};
  results.forEach(({ code, data }) => {
    arrivalMap[code] = data;
  });

 setMultiStopArrivals((prev) => ({ ...prev, ...arrivalMap }));
};



useEffect(() => {
  if (nearbyStops.length > 0) {
    // Fetch 5 first
    fetchArrivalsForNearbyStops(nearbyStops.slice(0, 5));

    // Defer rest after a short delay
    setTimeout(() => {
      fetchArrivalsForNearbyStops(nearbyStops.slice(5, 15));
    }, 300); // small delay
  }
}, [nearbyStops]);

const navigation = useNavigation();

const markerRefs = useRef({});

//Handle viewing route of selected bus
// ✅ View route and draw curved line if GeoJSON available
// ✅ View route and draw curved line if GeoJSON available

const handleViewRoute = async (serviceNo) => {
  console.log("🧭 Viewing route for:", serviceNo);
  setViewingRoute(true);
  setShowNearbyPins(false);

  // ✅ Use the cached fetchBusRoute (same as your working top code)
  const fetchedStops = await fetchBusRoute(serviceNo);
  console.log("📦 Raw route stops:", fetchedStops.length, "stops");

  if (!fetchedStops || fetchedStops.length === 0) {
    setRouteStops([]);
    setRouteCoords([]);
    return;
  }

  // Group by direction
  const grouped = {};
  for (let r of fetchedStops) {
    const key = `${r.Direction}-${r.OriginCode}-${r.DestinationCode}`;
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(r);
  }

  // Debug: Show what routes we found
  console.log("📊 Grouped routes:", Object.keys(grouped));
  for (const [key, stops] of Object.entries(grouped)) {
    console.log(`  Route ${key}: ${stops.length} stops`);
  }

  let bestRoute = null;
  let maxStops = 0;
  for (const [key, stops] of Object.entries(grouped)) {
    if (stops.length > maxStops) {
      maxStops = stops.length;
      bestRoute = stops;
    }
  }

  // Try to find route with selected stop
  if (selectedStop && selectedStop.BusStopCode) {
    for (const [key, stops] of Object.entries(grouped)) {
      if (stops.some(s => s.BusStopCode === selectedStop.BusStopCode)) {
        bestRoute = stops;
        console.log(`🎯 Using route with selected stop: ${key}`);
        break;
      }
    }
  }

  if (!bestRoute) {
    console.log("❌ No suitable route found");
    setRouteStops([]);
    setRouteCoords([]);
    return;
  }

  const sortedRoute = bestRoute.sort((a, b) => a.StopSequence - b.StopSequence);
  
  // ✅ Load GeoJSON (same as your working top code)
const routeGeo = await loadRouteGeoJSON();


  console.log("🔍 Searching for GeoJSON feature:", {
    serviceNo,
    direction: bestRoute[0]?.Direction,
    totalFeatures: routeGeo?.features?.length || 0,
  });

  // ✅ Optimized stop mapping (from your bottom code)
  const stopMap = new Map(busStops.map(s => [s.BusStopCode, s]));
  const validStops = sortedRoute
    .map((r) => {
      const stop = stopMap.get(r.BusStopCode);
      if (!stop) return null;
      return {
        ...r,
        Latitude: stop.Latitude,
        Longitude: stop.Longitude,
        Description: stop.Description || r.BusStopCode,
        RoadName: stop.RoadName || '',
      };
    })
    .filter(Boolean);

  console.log(`✅ Setting ${validStops.length} valid stops for route ${serviceNo}`);
  setRouteStops(validStops);

  // ✅ Find matching GeoJSON feature (same as your working top code)
const dir = bestRoute[0]?.Direction;
const origin = bestRoute[0]?.OriginCode;
const destination = bestRoute[0]?.DestinationCode;

console.log("🔎 Matching against GeoJSON using:", {
  serviceNo,
  direction: dir,
  origin,
  destination,
});


// Also check what direction you're actually looking for
console.log("🎯 Target direction:", dir, typeof dir);

const routeFeatures = routeGeo?.features?.filter(f => f.properties.ServiceNo === serviceNo);
console.log(`🚌 Route ${serviceNo} features found:`, routeFeatures?.length);


let geoFeature = null;
if (routeFeatures && routeFeatures.length > 0) {
  // First try to find exact direction match
  geoFeature = routeFeatures.find(f => f.properties.Direction == dir);
  
  if (!geoFeature) {
    console.log(`⚠️ No Direction ${dir} found, using available direction`);
    
    // If no exact direction match, choose the pattern with most coordinates
    geoFeature = routeFeatures.reduce((best, current) => {
      const currentLength = current.geometry?.coordinates?.length || 0;
      const bestLength = best?.geometry?.coordinates?.length || 0;
      return currentLength > bestLength ? current : best;
    }, null);
    
    console.log(`✅ Using Direction ${geoFeature?.properties.Direction}, Pattern ${geoFeature?.properties.pattern} with ${geoFeature?.geometry?.coordinates?.length} coordinates`);
  } else {
    console.log(`✅ Found exact Direction ${dir} match`);
  }
}

if (geoFeature && geoFeature.geometry?.coordinates) {
  let curvedCoords = geoFeature.geometry.coordinates.map(([lng, lat]) => ({
    latitude: lat,
    longitude: lng,
  }));
  
  // If we're using opposite direction data, reverse the coordinates
  if (geoFeature.properties.Direction != dir) {
    curvedCoords = curvedCoords.reverse();
    console.log("🔄 Reversed route coordinates for opposite direction");
  }
  
  console.log("🌀 Using GeoJSON curved route:", curvedCoords.length, "points");
  setRouteCoords(curvedCoords);
  
  setTimeout(() => {
    mapRef.current?.fitToCoordinates(curvedCoords, {
      edgePadding: { top: 80, right: 50, bottom: 80, left: 50 },
      animated: true,
    });
  }, 500);
} else {
  console.log("⚠️ No GeoJSON found, using straight lines");
  const fallbackCoords = validStops.map((s) => ({
    latitude: parseFloat(s.Latitude),
    longitude: parseFloat(s.Longitude),
  }));
  setRouteCoords(fallbackCoords);
  
  setTimeout(() => {
    mapRef.current?.fitToCoordinates(fallbackCoords, {
      edgePadding: { top: 80, right: 50, bottom: 80, left: 50 },
      animated: true,
    });
  }, 500);
}
}



useEffect(() => {
  console.log("🧭 routeCoords:", routeCoords);
}, [routeStops]);

//Highlight selected stop from Flatlist for routes
//Highlight selected stop from Flatlist for routes
const handleSelectStopFromMap = (stop, index) => {
  // 1. Animate camera first
  mapRef.current?.animateCamera({
    center: {
      latitude: parseFloat(stop.Latitude),
      longitude: parseFloat(stop.Longitude),
    },
    zoom: 16,
    heading: 0,
    pitch: 0,
  }, { duration: 800 });

  // 2. Only update the selected stop (this will change the marker color)
  setSelectedStop(stop);

  // 3. Show callout after animation
  setTimeout(() => {
    const ref = markerRefs.current[stop.BusStopCode];
    if (ref) ref.showCallout();
  }, 300);
  
  // 4. Scroll to the item in route list
  setTimeout(() => {
    const stopIndex = routeStops.findIndex(s => s.BusStopCode === stop.BusStopCode);
    if (routeListRef.current && stopIndex >= 0 && stopIndex < routeStops.length) {
      routeListRef.current.scrollToIndex({
        index: stopIndex,
        animated: true,
      });
    }
  }, 100);

  // 5. REMOVED: Don't fetch data automatically - only update UI
  // This prevents the re-render that was happening before
};

// Keep the separate refresh function for manual data updates
const refreshArrivalData = () => {
  if (selectedStop) {
    setLoading(true);
    fetchArrivalForStop(selectedStop);
  }
};

// Updated onSelectStop function to match handleSelectStopFromMap behavior
const onSelectStopFromList = (stop) => {
  const isSameStop = selectedStop?.BusStopCode === stop.BusStopCode;

  // Only update the selected stop (no data fetching)
  setSelectedStop(stop);
  setShowBusMarker(false);
setViewingService(null);
setShowBusMarker(false);

  // Only animate if it's a new stop
  if (!isSameStop) {
    setTimeout(() => {
      mapRef.current?.animateCamera({
        center: {
          latitude: parseFloat(stop.Latitude),
          longitude: parseFloat(stop.Longitude),
        },
        zoom: 16,
        heading: 0,
        pitch: 0,
      }, { duration: 800 });
    }, 200);
  }

  // Always show marker callout if available
  setTimeout(() => {
    const ref = markerRefs.current[stop.BusStopCode];
    if (ref) ref.showCallout();
  }, 300);
  
  // Scroll list to the tapped stop
  const stopIndex = routeStops.findIndex(s => s.BusStopCode === stop.BusStopCode);
  if (routeListRef.current && stopIndex >= 0 && stopIndex < routeStops.length) {
    routeListRef.current.scrollToIndex({
      index: stopIndex,
      animated: true,
    });
  }
};

  //Zoom into selected location
  const mapRef = useRef(null);

//Search Text and Filtered Suggestions

const [query, setQuery] = useState('');

//Save scroll state
//For arrivals
const flatListRef = useRef(null);
const scrollOffset = useRef(0);
//For scrolling
const routeListRef = useRef(null);




const USE_MOCK_DATA = false; // ← switch to false later to go back to real API
const handleSearch = (text) => {
  setQuery(text);

  if (text.length < 2) {
    setFilteredStops([]);
    setFilteredServices([]);
    return;
  }

  const lower = text.toLowerCase();

  const stopResults = busStops.filter(
    stop =>
      stop.Description.toLowerCase().includes(lower) ||
      stop.BusStopCode.includes(text)
  ).slice(0, 10);

  const serviceResults = cachedRoutes && Array.isArray(cachedRoutes)
    ? cachedRoutes
        .filter(route => route.ServiceNo.includes(text))
        .map(route => route.ServiceNo)
    : [];

  const uniqueServiceNos = [...new Set(serviceResults)].slice(0, 5);

  setFilteredStops(stopResults);
  setFilteredServices(uniqueServiceNos);
};


//Called when user search for a bus service number in search bar
const handleSelectService = async (serviceNo) => {
  setQuery('');
  setFilteredStops([]);
  setFilteredServices([]);

  const routeData = await fetchBusRoute(serviceNo);
  const grouped = {};

  for (let r of routeData) {
    const key = `${r.Direction}-${r.OriginCode}-${r.DestinationCode}`;
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(r);
  }

  const best = Object.values(grouped).sort((a, b) => b.length - a.length)[0];
  const sorted = best.sort((a, b) => a.StopSequence - b.StopSequence);

  const stopMap = new Map(busStops.map(s => [s.BusStopCode, s]));
  const fullStops = sorted
    .map((r) => ({
      ...r,
      ...stopMap.get(r.BusStopCode)
      ,
    }))
    .filter((s) => s.Latitude && s.Longitude);

  // ⛳️ Instead of showing a panel, navigate to the route screen
  navigation.navigate('RouteDetailScreen', {
    serviceNo,
    stops: fullStops,
  });
};



// Fixed handleSelectServiceBus function- live bus arrival results
const handleSelectServiceBus = (nextBus) => {
  if (!nextBus?.Latitude || !nextBus?.Longitude || !nextBus?.ServiceNo) {
    alert("Live location not available for this bus.");
    return;
  }

  const lat = parseFloat(nextBus.Latitude);
  const lng = parseFloat(nextBus.Longitude);
  const newCoord = { latitude: lat, longitude: lng };
  const serviceNo = nextBus.ServiceNo;

  setViewingService(serviceNo);

  mapRef.current?.animateToRegion(
    {
      ...newCoord,
      latitudeDelta: 0.002,
      longitudeDelta: 0.002,
    },
    800
  );

  setBusLocations((prev) => {
    const existing = prev[serviceNo];
    if (existing && typeof existing.timing === 'function') {
      existing.timing(newCoord, 1000).start();
      return prev;
    } else {
      return {
        ...prev,
        [serviceNo]: new AnimatedRegion({
          ...newCoord,
          latitudeDelta: 0.001,
          longitudeDelta: 0.001,
        }),
      };
    }
  });

  setShowBusMarker(true);
};



//Function for user selecting a bus stop from suggestions

const handleSelectStop = (stop)=>{
  setViewingRoute(false);
  setRouteStops([]);               
  setRouteCoords([]);
setShowBusMarker(false);
setViewingService(null);
setShowBusMarker(false);
  
  setSelectedStop(stop);
  setQuery(`${stop.Description} (${stop.BusStopCode})`);
  setFilteredStops([]);
  setLoading(true);
  fetchArrivalForStop(stop);


//Recalculate nearby stops from selected location

const newNearby = getNearbyBusStops(stop.Latitude, stop.Longitude, busStops,1000)
.sort((a,b)=>{
  const da = getDistance(stop.Latitude, stop.Longitude, a.Latitude, a.Longitude);
      const db = getDistance(stop.Latitude, stop.Longitude, b.Latitude, b.Longitude);
      return da - db;
});

setNearbyStops(newNearby);


  setTimeout(()=>{
    mapRef.current?.animateToRegion({
      latitude:parseFloat(stop.Latitude),
       longitude: parseFloat(stop.Longitude),
        latitudeDelta: 0.002,
        longitudeDelta: 0.002,
    }, 1000);
  }, 200)
}


  const getNearestBusStop = (lat, lng, busStops) => {
    if (!busStops || busStops.length === 0) {
      console.log('❌ getNearestBusStop: No bus stops provided');
      return null;
    }

    let nearest = null;
    let minDist = Infinity;

    for (let stop of busStops) {
      const dist = getDistance(lat, lng, stop.Latitude, stop.Longitude);
      if (dist < minDist) {
        minDist = dist;
        nearest = stop;
      }
    }

    if (minDist > 5000) {
      console.warn(`⚠️ Nearest stop is ${Math.round(minDist)}m away`);
    }

    console.log('🎯 getNearestBusStop result:', {
      found: !!nearest,
      distance: Math.round(minDist),
      stop: nearest
        ? {
            BusStopCode: nearest.BusStopCode,
            Description: nearest.Description,
            allProperties: Object.keys(nearest),
          }
        : null,
    });

    return nearest;
  };

  // Haversine formula
  const getDistance = (lat1, lon1, lat2, lon2) => {
    const R = 6371e3; // meters
    const toRad = (deg) => deg * (Math.PI / 180);
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };


  // Then, get user location and process after bus stops are loaded
  // useEffect(() => {
  //   if (busStops.length === 0) return; // Wait for bus stops to be loaded

  //   const initializeLocation = async () => {
  //     try {
  //       // 1. Ask for permission
  //       const { status } = await Location.requestForegroundPermissionsAsync();
  //       if (status !== 'granted') {
  //         setError('Location permission not granted');
  //         setLoading(false);
  //         return;
  //       }

  //       // 2. Get Location
  //       const userLoc = await Location.getCurrentPositionAsync({});
  //       const { latitude, longitude } = userLoc.coords;

  //       if (!isInSingapore(latitude, longitude)) {
  //         setError("This app's location is based in Singapore");
  //         setLoading(false);
  //         return;
  //       }

  //       console.log('📍 User location:', latitude, longitude);
  //       console.log('📊 Available bus stops:', busStops.length);
  //       setUserLocation({ latitude, longitude });

  //       // 3. Find nearest and nearby stops
  //       const nearest = getNearestBusStop(latitude, longitude, busStops);
  //       const nearby = getNearbyBusStops(latitude, longitude, busStops, 1000)
  //       .sort((a,b)=>{
  //         const da = getDistance(latitude,longitude,a.Latitude, a.Longitude);
  //         const db = getDistance(latitude,longitude,b.Latitude, b.Longitude);
  //         return da - db;
  //       });

  //       console.log('🔍 Location Results:', {
  //         userLat: latitude,
  //         userLng: longitude,
  //         nearestStop: nearest
  //           ? `${nearest.Description} (${nearest.BusStopCode})`
  //           : 'None found',
  //         nearbyCount: nearby.length,
  //         nearbyStops: nearby
  //           .slice(0, 3)
  //           .map((s) => `${s.Description} (${s.BusStopCode})`)
  //           .join(', '),
  //       });

  //       console.log(
  //         '🏁 Nearest stop coordinates:',
  //         nearest.Latitude,
  //         nearest.Longitude
  //       );

  //       if (!nearest) {
  //         console.error('❌ No nearest stop found!');
  //         setError('No nearby bus stops found');
  //         setLoading(false);
  //         return;
  //       }

  //       console.log(
  //         '✅ Setting nearest stop:',
  //         nearest.Description,
  //         nearest.BusStopCode
  //       );
  //       setNearestStop(nearest);
  //       setSelectedStop(nearest);
  //       setNearbyStops(nearby);
  //       await fetchArrivalsForNearbyStops(nearby);

  //       // 4. Fetch arrival for nearest stop
  //       console.log(
  //         '🚌 About to fetch arrivals for:',
  //         nearest.Description,
  //         nearest.BusStopCode
  //       );
  //       await fetchArrivalForStop(nearest);
  //     } catch (e) {
  //       console.error('Error initializing location:', e);
  //       setError('Something went wrong getting your location.');
  //       setLoading(false);
  //     }
  //   };

  //   initializeLocation();
  // }, [busStops]); // Only run after busStops is populated
const initializeLocation = async (allStops) => {
  // 1. Ask for permission
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') {
    throw new Error('Location permission not granted');
  }

  // 2. Get Location
  const userLoc = await Location.getCurrentPositionAsync({});
  const { latitude, longitude } = userLoc.coords;

  if (!isInSingapore(latitude, longitude)) {
    throw new Error("This app's location is based in Singapore");
  }

  console.log('📍 User location:', latitude, longitude);
  console.log('📊 Available bus stops:', busStops.length);
  setUserLocation({ latitude, longitude });

  // 3. Find nearest and nearby stops
  const nearest = getNearestBusStop(latitude, longitude, allStops);
  if (!nearest) {
    throw new Error('No nearby bus stops found');
  }

  const nearby = getNearbyBusStops(latitude, longitude, allStops, 1000)
    .sort((a, b) => {
      const da = getDistance(latitude, longitude, a.Latitude, a.Longitude);
      const db = getDistance(latitude, longitude, b.Latitude, b.Longitude);
      return da - db;
    });

  console.log('🔍 Location Results:', {
    userLat: latitude,
    userLng: longitude,
    nearestStop: nearest
      ? `${nearest.Description} (${nearest.BusStopCode})`
      : 'None found',
    nearbyCount: nearby.length,
    nearbyStops: nearby
      .slice(0, 3)
      .map((s) => `${s.Description} (${s.BusStopCode})`)
      .join(', '),
  });

  setNearestStop(nearest);
  setSelectedStop(nearest);
  setNearbyStops(nearby);

  // 4. Fetch arrivals
  await fetchArrivalsForNearbyStops(nearby);
  await fetchArrivalForStop(nearest);
};


 // Auto-refresh arrivals every 30s for selected stop AND active viewingService
useEffect(() => {
  if (!selectedStop || !viewingService) return;

  const interval = setInterval(() => {
    fetchArrivalForStop(selectedStop, true); // refresh in background
  }, 30000);

  return () => clearInterval(interval);
}, [selectedStop, viewingService]); // ✅ Add viewingService


const STOPS_JSON_URL = "https://raw.githubusercontent.com/Jesmond23/sg-bus-data/main/bus_stops.json";

const fetchAllBusStops = async () => {
  try {
    // Try GitHub-hosted file first
    const response = await fetch(STOPS_JSON_URL);
    const data = await response.json();
    setBusStops(data);
    console.log("✅ Loaded bus stops from GitHub:", data.length);
    return data;
  } catch (jsonErr) {
    console.warn("⚠️ GitHub fetch failed, falling back to live API...", jsonErr);

    // Fallback to live LTA API
    try {
      let allStops = [];
      let skip = 0;
      let fetched = 0;

      do {
        const response = await fetch(
          `https://datamall2.mytransport.sg/ltaodataservice/BusStops?$skip=${skip}`,
          {
            method: 'GET',
            headers: {
              AccountKey: LTA_API_Key,
              accept: 'application/json',
            },
          }
        );
        const data = await response.json();
        fetched = data.value.length;
        allStops = allStops.concat(data.value);
        skip += 500;
      } while (fetched === 500);

      console.log("✅ Loaded bus stops from LTA API:", allStops.length);
      setBusStops(allStops);
    } catch (apiErr) {
      console.error("❌ Failed to fetch from both GitHub and LTA API", apiErr);
      setError("Could not load bus stops.");
    }
  }
};

useEffect(() => {
  fetchAllBusStops();
}, []);

const arrivalCache = {}; // BusStopCode → { data, timestamp }


const fetchArrivalForStop = async (stop, preventLoading = false) => {
  if (!stop || !stop.BusStopCode || !stop.Description) {
    console.error('❌ Invalid stop provided:', stop);
    setError('Invalid stop selected');
    setLoading(false);
    return;
  }

if (
  !preventLoading &&
  (!arrivalCache[stop.BusStopCode] || Date.now() - arrivalCache[stop.BusStopCode].timestamp >= 30000)
) {
  setLoading(true);
}
  // ✅ MOCK DATA SHORT-CIRCUIT
  if (USE_MOCK_DATA) {
    console.log('🧪 Using mock data for testing...');
    console.log("✅ MOCK ARRIVAL triggered with:", stop.Description);

    const mockData = [
      {
        ServiceNo: "190",
        Operator: "SMRT",
        NextBus: {
          EstimatedArrival: new Date(Date.now() + 3 * 60 * 1000).toISOString(),
          Type: "DD",
          Load: "SDA",
          Feature: "WAB",
          Latitude: "1.3812",
          Longitude: "103.7649",
        },
        NextBus2: {
          EstimatedArrival: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
          Type: "SD",
          Load: "SEA",
          Feature: "",
        },
        NextBus3: {
          EstimatedArrival: new Date(Date.now() + 17 * 60 * 1000).toISOString(),
          Type: "BD",
          Load: "LSD",
          Feature: "WAB",
        },
      },
    ];

    console.log('📦 mockData:', mockData);
    setBusArrival(mockData);
    setMultiStopArrivals((prev) => ({
  ...prev,
  [stop.BusStopCode]: mockData, // 🧪 insert mockData into the multi-stop arrivals mapping
}));
    setLastUpdated(new Date());
    handleBusMarkerAnimation(mockData[0]?.NextBus);
    setError(null);
    setLoading(false);
    return;
  }

  // ✅ CACHE CHECK
  const cached = arrivalCache[stop.BusStopCode];
  const now = Date.now();

  if (cached && now - cached.timestamp < 30000) {
    console.log("⚡ Using cached data for", stop.BusStopCode);
    setBusArrival(cached.data);
    setLastUpdated(new Date(cached.timestamp));
    handleBusMarkerAnimation(cached.data[0]?.NextBus);
    setError(null);
    setLoading(false);
    return;
  }

  try {
    const arrivalResponse = await fetch(
      `https://datamall2.mytransport.sg/ltaodataservice/v3/BusArrival?BusStopCode=${stop.BusStopCode}`,
      {
        method: 'GET',
        headers: {
          AccountKey: LTA_API_Key,
          accept: 'application/json',
        },
      }
    );

    const arrivalData = await arrivalResponse.json();
    const services = arrivalData.Services || [];

    console.log("📊 API services received:", services.length);

    // Save to cache
    arrivalCache[stop.BusStopCode] = {
      data: services,
      timestamp: now,
    };

    setBusArrival(services);
     setMultiStopArrivals((prev) => ({
    ...prev,
    [stop.BusStopCode]: services,
  }));
    setLastUpdated(new Date());
   if (viewingService) {
  const matching = services.find(s => s.ServiceNo === viewingService);
  if (matching?.NextBus?.Latitude && matching?.NextBus?.Longitude) {
    handleBusMarkerAnimation({
      ...matching.NextBus,
      ServiceNo: matching.ServiceNo,
    });
  }
}


    // Animate list fade
    fadeAnim.setValue(0);
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 500,
      useNativeDriver: true,
    }).start();

    // Restore scroll position
    setTimeout(() => {
      if (flatListRef.current) {
        flatListRef.current.scrollToOffset({
          offset: scrollOffset.current,
          animated: false,
        });
      }
    }, 0);

    setError(null);
    setLoading(false);
  } catch (e) {
    console.error('❌ Error fetching arrivals:', e);
    setError('Failed to fetch arrivals');
    setLoading(false);
  }
};

// Utility for bus marker logic
const handleBusMarkerAnimation = (nextBus) => {
  if (!nextBus?.Latitude || !nextBus?.Longitude || !nextBus?.ServiceNo) return;

  const lat = parseFloat(nextBus.Latitude);
  const lng = parseFloat(nextBus.Longitude);
  const serviceNo = nextBus.ServiceNo;
  const newCoord = { latitude: lat, longitude: lng };

  setViewingService(serviceNo); // ✅ Only if this is intentional

  setBusLocations((prev) => {
    const existing = prev[serviceNo];
    if (existing && typeof existing.timing === 'function') {
      existing.timing(newCoord).start();
      return prev;
    } else {
      return {
        ...prev,
        [serviceNo]: new AnimatedRegion({
          ...newCoord,
          latitudeDelta: 0.001,
          longitudeDelta: 0.001,
        }),
      };
    }
  });

  setShowBusMarker(true); // ✅ Ensure it's visible
};



//Show bus stops where map is currently at
const stopsInView = mapRegion && mapRegion.latitudeDelta < 0.05
  ? busStops.filter((stop) => {
      if (!stop.Latitude || !stop.Longitude) return false;
      const lat = parseFloat(stop.Latitude);
      const lng = parseFloat(stop.Longitude);
      return (
        lat > mapRegion.latitude - mapRegion.latitudeDelta / 2 &&
        lat < mapRegion.latitude + mapRegion.latitudeDelta / 2 &&
        lng > mapRegion.longitude - mapRegion.longitudeDelta / 2 &&
        lng < mapRegion.longitude + mapRegion.longitudeDelta / 2
      );
    })
  : [];

    //Save state of pin point location
  useEffect(()=>{
    const loadTogglePreference = async()=>{
      const saved = await AsyncStorage.getItem('showNearbyPins');
      if(saved !== null) setShowNearbyPins(saved === 'true');
    };
    loadTogglePreference();
  },[]);




return (
   <SafeAreaView style={[styles.safeArea, { backgroundColor }]}>
<View style={[styles.container, { flex: 1, position: 'relative' }]}>
<View
  style={{
    position: 'absolute',
    top: 10,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 999,
  }}
>
 
  {/* 🔍 Search Button */}
  <TouchableOpacity
    onPress={() =>
      navigation.navigate('SearchScreen', {
        handleSelectStop,
        handleSelectService,
      })
    }
    style={{
      backgroundColor: 'white',
      padding: 10,
      borderRadius: 24,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 3,
      marginRight:8,
      elevation: 3,
    }}
  >
    <Ionicons name="search" size={20} color="#555" />
  </TouchableOpacity>
   {/* 🎁 Donate Button */}
  <TouchableOpacity
    onPress={() => setShowDonation(true)}
    style={{
  width: 40,
  height: 40,
  borderRadius: 20,
  backgroundColor: 'white',
  justifyContent: 'center',
  alignItems: 'center',
  shadowColor: '#000',
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.1,
  shadowRadius: 3,
  elevation: 3,
}}
  >
   <Image source={heartIcon} style={{ width: 20, height: 20 }} />
  </TouchableOpacity>

</View>


{/* Map Section */}
<View style={[
  styles.mapContainer,
  viewingRoute && { height: 250 }  // Shrinks map if viewing route
]}>
  {userLocation && (
    <MapView
      style={styles.map}
      showsUserLocation={true}
      initialRegion={{
        latitude: userLocation.latitude,
        longitude: userLocation.longitude,
        latitudeDelta: 0.005,
        longitudeDelta: 0.005,
      }}
      ref={mapRef}
      onRegionChangeComplete={(region) => setMapRegion(region)}
    >
      {/* Polyline for bus route */}
      {routeCoords.length > 0 && (
        <Polyline coordinates={routeCoords} strokeColor="blue" strokeWidth={4} />
      )}

      {/* Bus stop markers in view */}
      {stopsInView.map((stop, index) => (
        <Marker
          key={`marker-${stop.BusStopCode}`}
          coordinate={{
            latitude: parseFloat(stop.Latitude),
            longitude: parseFloat(stop.Longitude),
          }}
          ref={(ref) => {
            if (ref) markerRefs.current[stop.BusStopCode] = ref;
          }}
          title={stop.Description}
          description={`Bus Stop Code: ${stop.BusStopCode}`}
          onPress={() => handleSelectStopFromMap(stop, index)}
          onCalloutPress={() => navigation.navigate('BusStopDetails', { stop })}
          tracksViewChanges={false}
          opacity={0.01}
          anchor={{ x: 0.5, y: 0.5 }}
          calloutAnchor={{ x: 0.5, y: 0.3 }}
        />
      ))}

      {/* Route stop markers (blue, red, purple) */}
      {viewingRoute && routeStops.map((stop, index) => {
        const isSelected = stop.BusStopCode === selectedStop?.BusStopCode;
        const isLast = index === routeStops.length - 1;

        return (
          <Marker
            key={`stop-${stop.BusStopCode}-${index}`}
            coordinate={{
              latitude: parseFloat(stop.Latitude),
              longitude: parseFloat(stop.Longitude),
            }}
            title={stop.Description || stop.BusStopCode}
            description={`🛑 Destination • Stop ${index + 1} • ${stop.BusStopCode}`}
            pinColor={isLast ? 'purple' : isSelected ? 'red' : 'blue'}
            ref={(ref) => {
              if (ref) markerRefs.current[stop.BusStopCode] = ref;
            }}
            onPress={() => handleSelectStopFromMap(stop, index)}
            onCalloutPress={() => navigation.navigate('BusStopDetails', { stop })}
          />
        );
      })}

      {/* Green nearby pins */}
      {showNearbyPins &&
        nearbyStops.slice(0, 20).map((stop) => (
          <Marker
            key={stop.BusStopCode}
            coordinate={{
              latitude: parseFloat(stop.Latitude),
              longitude: parseFloat(stop.Longitude),
            }}
            title={stop.Description}
            description={`Bus Stop Code: ${stop.BusStopCode}`}
            pinColor="green"
            onCalloutPress={() => navigation.navigate('BusStopDetails', { stop })}
          />
        ))}

      {/* Animated Bus marker */}
  {/* ✅ Animated Bus marker */}
{showBusMarker && viewingService && busLocations[viewingService] && (
  <Marker.Animated
    coordinate={busLocations[viewingService]}
    title={`Bus Location - ${viewingService}`}
    description="Live bus position"
  >
    <Image
      source={require('./assets/bus-icon.png')}
      style={{ width: 36, height: 36 }}
      resizeMode="contain"
    />
  </Marker.Animated>
)}

      {/* Selected stop pin (red) */}
      {selectedStop && (
        <Marker
          coordinate={{
            latitude: parseFloat(selectedStop.Latitude),
            longitude: parseFloat(selectedStop.Longitude),
          }}
          title={selectedStop.Description}
          description={`Bus Stop Code: ${selectedStop.BusStopCode}`}
          pinColor="red"
          ref={(ref) => {
            if (ref) markerRefs.current[selectedStop.BusStopCode] = ref;
          }}
          onCalloutPress={() => navigation.navigate('BusStopDetails', { stop: selectedStop })}
        />
      )}
    </MapView>
  )}

  {/* 📍 Go to My Location */}
  <TouchableOpacity
    onPress={async () => {
      if (!userLocation) return;
      const nearest = getNearestBusStop(userLocation.latitude, userLocation.longitude, busStops);
      if (nearest) {
  // Just highlight and center the stop without re-fetching
  mapRef.current?.animateCamera({
    center: {
      latitude: parseFloat(nearest.Latitude),
      longitude: parseFloat(nearest.Longitude),
    },
    zoom: 17,
    heading: 0,
    pitch: 0,
  }, { duration: 800 });

  setSelectedStop(nearest); // Just highlight the stop

  setTimeout(() => {
    const ref = markerRefs.current[nearest.BusStopCode];
    if (ref) ref.showCallout();
  }, 300);
}

  
    }}
    style={{
      position: 'absolute',
      bottom: 20,
      right: 10,
      backgroundColor: 'white',
      padding: 10,
      borderRadius: 24,
      elevation: 5,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.3,
      shadowRadius: 4,
      zIndex: 999,
    }}
  >
    <Text style={{ fontSize: 20 }}>📍</Text>
  </TouchableOpacity>

  {/* 📌 Toggle Nearby Pins */}
  <TouchableOpacity
    onPress={() => {
      const newPinState = !showNearbyPins;
      setShowNearbyPins(newPinState);

      if (newPinState && viewingRoute && selectedStop) {
        const nearby = getNearbyBusStops(
          selectedStop.Latitude,
          selectedStop.Longitude,
          busStops,
          1000
        ).sort((a, b) =>
          getDistance(selectedStop.Latitude, selectedStop.Longitude, a.Latitude, a.Longitude) -
          getDistance(selectedStop.Latitude, selectedStop.Longitude, b.Latitude, b.Longitude)
        );
        setNearbyStops(nearby);
      }
    }}
    style={{
      position: 'absolute',
      top: 60,
      right: 10,
      backgroundColor: 'white',
      padding: 10,
      borderRadius: 24,
      elevation: 5,
      zIndex: 999,
    }}
    accessibilityLabel="Toggle nearby bus stops"
  >
    <Image
      source={showNearbyPins ? pinOnIcon : pinOffIcon}
      style={{ width: 24, height: 24 }}
    />
  </TouchableOpacity>
</View>

<Animated.View style={{ opacity: viewingRoute ? 0 : 1 }}>
  <FlatList
  ref={nearbyListRef}
   onLayout={() => setFlatListReady(true)}
    data={nearbyStops.slice(0, 15)}
    keyExtractor={(item) => item.BusStopCode}
    contentContainerStyle={{
  paddingBottom: Math.max(200, screenHeight * 0.4), // adapt to screen
}}
onContentSizeChange={() => {
  if (
    shouldScrollToSelectedStop &&
    selectedStop &&
    nearbyListRef.current &&
    nearbyStops.length > 0
  ) {
    const index = nearbyStops.findIndex(
      (s) => s.BusStopCode === selectedStop.BusStopCode
    );

    if (index !== -1) {
      handleSelectStop(selectedStop); // ✅ Expand first

      setTimeout(() => {
        // ✅ Double-check ref still exists
        if (nearbyListRef.current?.scrollToIndex) {
         scrollToStop(selectedStop);

          setHighlightedStopCode(selectedStop.BusStopCode);
          setTimeout(() => setHighlightedStopCode(null), 1500);
          setShouldScrollToSelectedStop(false);
        } else {
          console.warn("⚠️ nearbyListRef.current is still null on scroll attempt");
        }
      }, 300);
    }
  }
}}


  onScrollToIndexFailed={({ index }) => {
    setTimeout(() => {
    scrollToStop(selectedStop);
    }, 500);
  }}
    renderItem={({ item }) => {
      const arrivals = multiStopArrivals[item.BusStopCode] || [];
      console.log(`🚌 Rendering ${item.BusStopCode}: ${arrivals.length} services`);
      const isExpanded = expandedStopCode === item.BusStopCode;

      
  const rowColor = highlightedStopCode === item.BusStopCode
  ? (darkMode ? '#392c4b' : '#d1e7ff') // ✅ dark/light mode highlight
  : (darkMode ? '#1c1c1e' : '#f5f5f5'); // ✅ base row colors


const textColor = darkMode ? 'white' : 'black';

      return (
  <View
   ref={(ref) => {
    if (ref) stopRefs.current[item.BusStopCode] = ref;
  }} 
  style={{
  padding: 12,
  marginBottom: 8,
backgroundColor: rowColor,

  borderRadius: 10,
  borderWidth: highlightedStopCode === item.BusStopCode ? 1 : 0,
  borderColor: '#3399ff',
}}>
  {/* Entire top row: description, favorite, and details icon */}
 <View style={{ flexDirection: 'row', alignItems: 'center' }}>
  {/* 📍 Stop name — tapping this expands/collapses */}
  <TouchableOpacity
    style={{ flex: 1 }}
    onPress={() => {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      const newStop = expandedStopCode === item.BusStopCode ? null : item;
      setExpandedStopCode(newStop?.BusStopCode || null);

      if (newStop) {
        setSelectedStop(newStop);
        mapRef.current?.animateCamera({
          center: {
            latitude: parseFloat(newStop.Latitude),
            longitude: parseFloat(newStop.Longitude),
          },
          zoom: 17,
        }, { duration: 800 });

        const index = nearbyStops.findIndex(s => s.BusStopCode === newStop.BusStopCode);
        // Scroll by offset instead
   setTimeout(() => {
        scrollToStop(newStop); // ← this is your new scroll function
      }, 100);

        setTimeout(() => {
          const ref = markerRefs.current[newStop.BusStopCode];
          if (ref) ref.showCallout();
        }, 300);
      }
    }}
  >
    <Text style={{ fontWeight: 'bold', fontSize: 16, color: textColor }}>
       {item.Description} ({item.BusStopCode})
    </Text>
  </TouchableOpacity>
 <TouchableOpacity
      style={{
        position: 'absolute',
        top: 100,
        right: 20,
        backgroundColor: 'red',
        padding: 10,
        borderRadius: 5,
        zIndex: 1000,
      }}
      onPress={testNotification}
    >
      <Text style={{ color: 'white', fontWeight: 'bold' }}>
        TEST NOTIFICATION
      </Text>
    </TouchableOpacity>
  {/* ❤️ Favorite button with bounce animation */}
  {(() => {
    // Init per-stop animation ref
    if (!scaleAnims.current[item.BusStopCode]) {
      scaleAnims.current[item.BusStopCode] = new Animated.Value(1);
    }
    const scale = scaleAnims.current[item.BusStopCode];

    const handleFavoritePress = () => {
      Haptics.selectionAsync();
      Animated.sequence([
        Animated.spring(scale, {
          toValue: 1.3,
          friction: 3,
          useNativeDriver: true,
        }),
        Animated.spring(scale, {
          toValue: 1,
          useNativeDriver: true,
        }),
      ]).start();

      toggleFavorite(item.BusStopCode);
    };

    return (
      <Animated.View style={{ transform: [{ scale }] }}>
        <TouchableOpacity onPress={handleFavoritePress} style={{ paddingHorizontal: 8 }} >
          <Text style={{ fontSize: 20 }}>
            {favorites.includes(item.BusStopCode) ? '❤️' : '🤍'}
          </Text>
        </TouchableOpacity>
      </Animated.View>
    );
  })()}

  {/* 🔍 Details button */}
  <TouchableOpacity onPress={() => navigation.navigate('BusStopDetails', { stop: item })}>
    <Ionicons name="chevron-forward" size={20} color="#555" />
  </TouchableOpacity>
</View>

  {/* Expanded bus services */}
  {isExpanded && (
    <View style={{ marginTop: 10 }}>
      {arrivals.length === 0 ? (
    <Text style={{ color: darkMode ? '#ccc' : 'gray' }}>
  No buses currently arriving
</Text>
      ) : (
        arrivals.map((service) => (
          <BusServiceCard
             key={darkMode ? `dark-${service.ServiceNo}` : `light-${service.ServiceNo}`}
            service={service}
            textColor={textColor}
              expandedCardColor={expandedCardColor}
  serviceHeaderColor={serviceHeaderColor}
  serviceTextColor={serviceTextColor}
  darkMode={darkMode}
            onViewRoute={(serviceNo) => {
              setSelectedStop(item);
              setViewingService(serviceNo);
              setViewingRoute(true);
              Animated.timing(slideAnim, {
                toValue: screenHeight * 0.4,
                duration: 300,
                useNativeDriver: false,
              }).start();
              handleViewRoute(serviceNo);
            }}
            onSelect={(nextBus) => handleSelectServiceBus(nextBus)}
          />
        ))
      )}
    </View>
  )}
</View>

      );
    }}
  />
</Animated.View>
{viewingRoute && (
    
  <Animated.View 
   {...panResponder.panHandlers}
   style={{
    position: 'absolute',
    top: slideAnim, // ⬅️ animate from bottom
    left: 0,
    right: 0,
    height: screenHeight * 0.6,
    backgroundColor: darkMode ? '#2d1e25' : 'white',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: -2 },
    shadowRadius: 4,
    elevation: 10,
    paddingHorizontal: 12,
    paddingTop: 12,
    zIndex: 999,
  }}>
    <TouchableOpacity
  onPress={closeRouteView}
  style={{
    padding: 8,
    backgroundColor: darkMode ? '#444' : '#e0e0e0',
    borderRadius: 8,
    marginBottom: 8,
  }}
>
  <Text style={{ textAlign: 'center', fontWeight: '600', color : textColor }}>
    🔙 Exit Route View
  </Text>
</TouchableOpacity>

    <Text style={{ fontSize: 16, fontWeight: 'bold', textAlign: 'center', marginBottom: 4, color : textColor }}>
      🚌 Viewing Route: {viewingService}
    </Text>

    <RouteStopsDisplay
      stops={routeStops}
      selectedStop={selectedStop}
      onSelectStop={onSelectStopFromList}
      flatListRef={routeListRef}
      filteredStops={filteredStops}
  filteredServices={filteredServices}
  handleSelectService={handleSelectService}
  textColor={textColor}
  darkMode={darkMode}
    />
  </Animated.View>
)}



    </View>
{initialLoading ? (
  <View style={styles.loadingOverlay}>
    <Video
      source={require('./assets/animations/loading-bus.mp4')}
      style={{ width: 300, height: 300 }}
      resizeMode="contain"
      isLooping
      shouldPlay
      isMuted
    />
    <Text style={{ marginTop: 10, fontSize: 16, color: textColor }}>Loading bus arrival timings...</Text>
  </View>
) : loading && (
  <Animated.View style={[styles.loadingOverlay, { opacity: fadeAnim }]}>
    <ActivityIndicator size="large" color="#007AFF" />
    <Text style={{ marginTop: 10, fontSize: 16, color : textColor }}>Refreshing bus arrivals...</Text>
  </Animated.View>
)}


{error && (
  <View style={styles.errorOverlay}>
    <Text style={[styles.errorText, { color : textColor }]}>{error}</Text>
  </View>
)}


<DonationModal visible={showDonation} onClose={() => setShowDonation(false)} />
  </SafeAreaView>
);

}

const styles = StyleSheet.create({

  safeArea: {
  flex: 1,
  backgroundColor: 'white', 
},

container: {
    flex: 1,
    justifyContent: 'flex-start', // Changed from 'center' to 'flex-start'
    padding: 4,
  },

map: {
    width: '100%',
    height: '100%',
    borderRadius: 10,
  },
  errorText: {
    color: 'red',
    textAlign: 'center',
    fontSize: 16,
  },
  selectedStopText: {
    fontSize: 14,
    color: 'gray',
    marginTop: 8,
    textAlign: 'center',
  },

  floatingButton:{
    position:'absolute',
    top:70,
    right:20,
    backgroundColor:'white',
      borderRadius: 24,
  padding: 10,
  elevation: 5, // for Android shadow
  shadowColor: '#000',
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.3,
  shadowRadius: 4,
  zIndex: 999,
  },
 
mapContainer: {
    position: 'relative',
    height: 300, // Increased from 250 to 300 for better visibility
    borderRadius: 12,
    overflow: 'hidden',
    marginTop: 70, // Space for search bar (adjust based on your search bar height)
    marginBottom: 10,
    marginHorizontal: 4,
  },

autocompleteContainer: {
  position: 'absolute',
  top: 10,
  left: 10,
  right: 10,
  backgroundColor: 'white',
  borderRadius: 8,
  paddingHorizontal: 8,
  paddingVertical: 4,
  shadowColor: '#000',
  shadowOffset: { width: 0, height: 1 },
  shadowOpacity: 0.2,
  shadowRadius: 2,
  elevation: 5,
  zIndex: 999,
},
 arrivalListContainer: {
    height: 270,  // ← your fixed scrollable height
    marginTop: 10,
  },

 



timing: {
  fontSize: 14,
  marginVertical: 2,
},
busCardGroup: {

  borderRadius: 12,
  padding: 10,
  marginBottom: 12,
  elevation: 2, // optional shadow on Android
},

arrivalRow: {
  flexDirection: 'row',
  justifyContent: 'space-around', // instead of space-between
  alignItems: 'center',
},

busSegment: {
  width: 100, // fixed width instead of flex: 1
  alignItems: 'center',
  borderWidth: 2,
  borderRadius: 10,
  marginHorizontal: 4,
  padding: 6,
  backgroundColor: 'white',
},


serviceHeader: {
  flexDirection: 'row',
  justifyContent: 'space-between',
  alignItems: 'center',
  paddingVertical: 6,
  paddingHorizontal: 10,
 
  borderRadius: 8,
  marginBottom: 4,
},

serviceNo: {
  fontSize: 16,
  fontWeight: 'bold',

},

serviceLink: {
  fontSize: 14,

  fontStyle: 'italic',
},

routeContainer: {

  borderRadius: 8,
  padding: 12,
  margin: 8,
  maxHeight: 300,
},
routeHeader: {
  fontSize: 16,
  fontWeight: 'bold',
  color: '#333',
  marginBottom: 4,
},
routeSubHeader: {
  fontSize: 12,
  color: '#666',
  marginBottom: 12,
},
stopItem: {
  flexDirection: 'row',
  alignItems: 'center',
  padding: 8,
  borderBottomWidth: 1,
  marginBottom: 2,
  borderRadius: 4,
},

disabledStop: {
  opacity: 0.6,
  backgroundColor: '#f5f5f5',
},
stopInfo: {
  flexDirection: 'row',
  alignItems: 'center',
  flex: 1,
},
stopNumber: {
  fontSize: 12,
  fontWeight: 'bold',
  color: '#666',
  minWidth: 30,
  textAlign: 'center',
},
stopDetails: {
  flex: 1,
  marginLeft: 8,
},
stopName: {
  fontSize: 14,
  color: '#333',
  fontWeight: '500',
},
currentStopText: {
  color: '#2196f3',
  fontWeight: 'bold',
},
stopCode: {
  fontSize: 11,
  color: '#999',
  marginTop: 2,
},
currentIndicator: {
  fontSize: 16,
  marginRight: 8,
},
noLocationIcon: {
  fontSize: 12,
  marginRight: 8,
},
routeList: {
  maxHeight: 200,
},
noRouteText: {
  textAlign: 'center',
  color: '#999',
  fontStyle: 'italic',
},


//Favourite stop
selectedStopRow: {
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  paddingHorizontal: 12,
  paddingVertical: 8,
  backgroundColor: '#f9f9f9',
  borderRadius: 8,
  borderWidth: 1,
  borderColor: '#ddd',
  marginBottom: 10,
  marginHorizontal: 10,
},

selectedStopLabel: {
  fontSize: 16,
  fontWeight: '500',
  color: '#333',
},

//Live arrival header
arrivalHeader:{
  fontSize:14,
  fontWeight:'600',
  marginTop:10,
  marginBottom:2,
    color: '#333',
},
updatedText: {
  fontSize: 11,
  color: 'gray',
  textAlign: 'center',
  marginBottom: 2,
},

arrivalHeaderBox: {
  paddingBottom: 4,
  marginBottom: 6,

  borderColor: '#eee',
  marginHorizontal: 4,
},

stopSelectorRow: {
  flexDirection: 'row',
  justifyContent: 'space-between',
  alignItems: 'center',
  padding: 12,
  margin: 10,
  backgroundColor: '#f9f9f9',
  borderRadius: 10,
  elevation: 2,
},
selectedStopLabel: {
  fontSize: 16,
  fontWeight: '600',
},
loadingOverlay: {
  ...StyleSheet.absoluteFillObject,
  justifyContent: 'center',
  alignItems: 'center',
  backgroundColor: 'white',
  zIndex: 999,
},

errorOverlay: {
  ...StyleSheet.absoluteFillObject,
  justifyContent: 'center',
  alignItems: 'center',
  backgroundColor: 'white',
  zIndex: 999,
},


});