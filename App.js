import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import BottomTabNavigator from './BottomTabNavigator';
import { FavoriteProvider } from './FavoriteContext';
import {ThemeProvider} from './ThemeContext'

const RootStack = createStackNavigator();

export default function App() {
  return (
        <ThemeProvider>
     <FavoriteProvider>
    <NavigationContainer>
      <RootStack.Navigator screenOptions={{ headerShown: false }}>
        <RootStack.Screen name="MainTabs" component={BottomTabNavigator} />
      </RootStack.Navigator>
    </NavigationContainer>
    </FavoriteProvider>
    </ThemeProvider>
  );
}
