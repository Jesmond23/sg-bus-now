import React, { useEffect, useState, useContext, useRef } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Animated, 
  Image
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FavoriteContext } from './FavoriteContext';

import DonationModal from './DonationModal';
const heartIcon = require('./assets/icons/hearts.png');

import * as Haptics from 'expo-haptics';

import { useTheme } from './ThemeContext';

import { fetchBusRoute } from './utils/fetchHelpers';

// Separate component for animated favorite card
function FavoriteItem({ item, onRemove, navigation, darkMode}) {

const cardColor = darkMode ? '#1e1e1e' : '#f9f9f9';
  const textColor = darkMode ? '#eee' : '#222';

  const scale = useRef(new Animated.Value(1)).current;

  const handleRemove = () => {
     Haptics.selectionAsync();
    Animated.sequence([
      Animated.timing(scale, {
        toValue: 1.2,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(scale, {
        toValue: 1,
        duration: 100,
        useNativeDriver: true,
      }),
    ]).start(() => onRemove(item.BusStopCode));
  };

return (
  <TouchableOpacity
      style={[styles.card, { backgroundColor: cardColor }]}
      onPress={() => navigation.navigate('BusStopDetails', { stop: item })}
    >
   <Text style={[styles.title, { color: textColor }]}>
        📍 {item.Description} ({item.BusStopCode})
      </Text>

    <Animated.View style={{ transform: [{ scale }] }}>
      <TouchableOpacity onPress={handleRemove}>
        <Text style={{ fontSize: 22 }}>
          ❤️
        </Text>
      </TouchableOpacity>
    </Animated.View>
  </TouchableOpacity>
);

}

export default function FavoritesScreen({ navigation }) {
  const { favorites, removeFavorite } = useContext(FavoriteContext);

const { darkMode } = useTheme(); // ✅ Grab theme

  // ✅ Theme-based colors
  const backgroundColor = darkMode ? '#121212' : '#fff';
  const textColor = darkMode ? '#eee' : '#222';
  const cardColor = darkMode ? '#1e1e1e' : '#f9f9f9';

  const [busStops, setBusStops] = useState([]);
  const [favoriteDetails, setFavoriteDetails] = useState([]);

  
  
const [showDonation, setShowDonation] = useState(false);



const handleViewRoute = async (serviceNo, selectedStop = null) => {
  if (!busStops || busStops.length === 0) {
    Alert.alert("Loading", "Bus stops data is still loading. Please try again.");
    return;
  }

 const response = await fetch("https://raw.githubusercontent.com/Jesmond23/sg-bus-data/main/bus_routes.json");
const allRoutes = await response.json();
const routeData = allRoutes.filter(r => r.ServiceNo === serviceNo);

  if (!routeData || routeData.length === 0) {
    Alert.alert("Route not found", `Could not find stops for Service ${serviceNo}`);
    return;
  }

  console.log(`🚌 Route ${serviceNo}: Found ${routeData.length} route entries`);

  // ✅ SIMPLE APPROACH: Just get unique stops per direction
  const direction1Stops = routeData.filter(r => r.Direction === 1);
  const direction2Stops = routeData.filter(r => r.Direction === 2);

  console.log(`📊 Direction 1: ${direction1Stops.length} entries, Direction 2: ${direction2Stops.length} entries`);

  // Pick the direction with more stops (or use selectedStop to decide)
  let selectedDirection = direction1Stops;
  
  if (selectedStop && selectedStop.BusStopCode) {
    // Check which direction contains the selected stop
    const inDir1 = direction1Stops.some(s => s.BusStopCode === selectedStop.BusStopCode);
    const inDir2 = direction2Stops.some(s => s.BusStopCode === selectedStop.BusStopCode);
    
    if (inDir2 && !inDir1) {
      selectedDirection = direction2Stops;
      console.log(`🎯 Using direction 2 (contains selected stop)`);
    } else {
      console.log(`🎯 Using direction 1 (contains selected stop or default)`);
    }
  } else {
    // Default to direction with more stops
    selectedDirection = direction1Stops.length >= direction2Stops.length ? direction1Stops : direction2Stops;
    console.log(`🎯 Using direction ${selectedDirection === direction1Stops ? '1' : '2'} (more stops)`);
  }

  // ✅ Remove duplicates by BusStopCode and keep the one with lowest StopSequence
  const uniqueStopsMap = new Map();
  selectedDirection.forEach(stop => {
    const existing = uniqueStopsMap.get(stop.BusStopCode);
    if (!existing || stop.StopSequence < existing.StopSequence) {
      uniqueStopsMap.set(stop.BusStopCode, stop);
    }
  });

  const sorted = Array.from(uniqueStopsMap.values())
    .sort((a, b) => a.StopSequence - b.StopSequence);

  console.log(`🔄 Deduplicated: ${selectedDirection.length} → ${sorted.length} unique stops`);

  // Create stopMap and enrich with stop info
  const stopMap = new Map(busStops.map(s => [s.BusStopCode, s]));

  const fullStops = sorted
    .map((r) => {
      const stopDetails = stopMap.get(r.BusStopCode);
      return {
        ...r,
        ...stopDetails,
      };
    })
    .filter((s) => s.Latitude && s.Longitude);

  console.log(`✅ Final stops with coordinates: ${fullStops.length}`);

  if (fullStops.length === 0) {
    Alert.alert("No stops found", `No valid stops found for Service ${serviceNo}`);
    return;
  }

  navigation.navigate('RouteDetailScreen', {
    serviceNo,
    stops: fullStops,
    currentStopCode: fullStops[0]?.BusStopCode,
  });
};


  useEffect(() => {
    const fetchStops = async () => {
      try {
        const res = await fetch("https://raw.githubusercontent.com/Jesmond23/sg-bus-data/main/bus_stops.json");
        const all = await res.json();
        setBusStops(all);
      } catch (err) {
        console.error("Failed to fetch bus stops:", err);
      }
    };
    fetchStops();
  }, []);

  useEffect(() => {
    const detailed = busStops.filter(stop => favorites.includes(stop.BusStopCode));
    setFavoriteDetails(detailed);
  }, [favorites, busStops]);

  const renderItem = ({ item }) => (
    <FavoriteItem item={item} onRemove={removeFavorite} navigation={navigation}
    darkMode={darkMode} />
  );

  return (
 <SafeAreaView style={[styles.safeArea, { backgroundColor }]}>
      {/* ✅ Header */}
{/* Custom Header */}
     <View style={[styles.header, { backgroundColor }]}>
        {/* Back Button */}
       <TouchableOpacity
  style={styles.leftButton}
  onPress={() => navigation.navigate('Home')}
  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}  // <-- 🔥 Makes it more tappable
>
  <View style={{ width: 40, height: 40, justifyContent: 'center', alignItems: 'center' }}>
   <Ionicons name="arrow-back" size={24} color={textColor} />
  </View>
</TouchableOpacity>

        {/* Centered Title */}
        <View style={styles.titleWrapper}>
          <Text style={styles.headerEmoji}>❤️</Text>
      <Text style={[styles.headerText, { color: textColor }]}>Favorites</Text>
        </View>

        {/* Right Buttons */}
         <View style={styles.headerRight}>
          <TouchableOpacity
 style={styles.circleButton}
            onPress={() =>
              navigation.navigate('SearchScreen', {
                handleSelectStop: (stop) =>
                  navigation.navigate('BusStopDetails', { stop }),

                // ✅ Use shared route handler here
                handleSelectService: (serviceNo) => handleViewRoute(serviceNo),
              })
            }
          >
            <Ionicons name="search" size={20} color="black" />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.circleButton, { marginLeft: 8 }]}
            onPress={() => setShowDonation(true)}
          >
            <Image source={heartIcon} style={{ width: 20, height: 20 }} />
          </TouchableOpacity>
        </View>
      </View>

      {/*Search Bar */}




      <View style={[styles.container, { backgroundColor }]}>
        {favoriteDetails.length === 0 ? (
       <Text style={[styles.empty, { color: textColor }]}>No favorites yet.</Text>
        ) : (
          <FlatList
            data={favoriteDetails}
            keyExtractor={(item) => item.BusStopCode}
            renderItem={renderItem}
            contentContainerStyle={{ padding: 12 }}
          />
        )}
      </View>
      <DonationModal visible={showDonation} onClose={() => setShowDonation(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: 'white',
  },

  header: {
    height: 64,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'white',
    position: 'relative',
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
    titleWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'absolute',
    top: '50%',
    left: 0,
    right: 0,
    justifyContent: 'center',
    transform: [{ translateY: -10 }],
  },
  headerEmoji: {
    fontSize: 18,
    marginRight: 4,
  },
   headerText: {
    fontSize: 18,
    fontWeight: '600',
  },

  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  empty: {
    textAlign: 'center',
    marginTop: 50,
    fontSize: 16,
    color: 'gray',
  },
  card: {
    backgroundColor: '#f9f9f9',
    padding: 14,
    marginVertical: 8,
    borderRadius: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    elevation: 2,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    flex: 1,
    flexWrap: 'wrap',
  },

circleButton: {
  width: 40,
  height: 40,
  borderRadius: 20,
  backgroundColor: '#ffffff',
  justifyContent: 'center',
  alignItems: 'center',
  marginLeft: 8,
  shadowColor: '#000',
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.1,
  shadowRadius: 3,
  elevation: 3,
},
leftButton: {
  position: 'absolute',
  left: 8,
  top: 12,
},

headerRight: {
  position: 'absolute',
  right: 16,
  top: 8,
  bottom: 8,
  flexDirection: 'row',
  alignItems: 'center',
},

});

