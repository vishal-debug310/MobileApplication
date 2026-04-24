import { View, StyleSheet, Platform, Text } from "react-native";
import MapView, { Marker } from "react-native-maps";
import { useEffect, useState } from "react";
import axios from "axios";
import { API_BASE_URL } from "../constants/api";

const API = API_BASE_URL;
const eventId = "e_test123";

export default function LiveTrack(){
  const canUseNativeMap = Platform.OS !== "android";

  const [location,setLocation] = useState({
    lat:30.7046,
    lng:76.7179
  });

  useEffect(()=>{

    const interval = setInterval(async()=>{

      const r = await axios.get(`${API}/v1/events/${eventId}`);
      const ev = r.data.event;

      if(ev.location){

        setLocation({
          lat:ev.location.lat,
          lng:ev.location.lng
        });

      }

    },3000);

    return ()=> clearInterval(interval);

  },[]);

  return(

    <View style={styles.container}>

      {canUseNativeMap ? (
        <MapView
          style={{flex:1}}
          region={{
            latitude:location.lat,
            longitude:location.lng,
            latitudeDelta:0.01,
            longitudeDelta:0.01
          }}
        >

          <Marker coordinate={{
            latitude:location.lat,
            longitude:location.lng
          }}/>

        </MapView>
      ) : (
        <View style={styles.fallbackMap}>
          <Text style={styles.fallbackTitle}>Live map preview unavailable on this Android build.</Text>
          <Text style={styles.fallbackCoords}>Lat: {location.lat.toFixed(5)}</Text>
          <Text style={styles.fallbackCoords}>Lng: {location.lng.toFixed(5)}</Text>
        </View>
      )}

    </View>

  );

}

const styles = StyleSheet.create({
  container:{ flex:1 },
  fallbackMap:{
    flex:1,
    justifyContent:"center",
    alignItems:"center",
    backgroundColor:"#0F172A",
    paddingHorizontal:20,
    gap:8
  },
  fallbackTitle:{
    color:"#F8FAFC",
    fontSize:16,
    fontWeight:"700",
    textAlign:"center"
  },
  fallbackCoords:{
    color:"#CBD5E1",
    fontSize:14,
    fontWeight:"600"
  }
});