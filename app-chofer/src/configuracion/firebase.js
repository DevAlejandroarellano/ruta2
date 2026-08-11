import { initializeApp } from "firebase/app";

import {
  getAuth,
  initializeAuth,
  getReactNativePersistence
} from "firebase/auth";

import AsyncStorage from "@react-native-async-storage/async-storage";

import { Platform } from "react-native";



const firebaseConfig = {


  apiKey:
    "AIzaSyCid666GhaLBUtFi_CY5WmLz9iwrQrHFPg",


  authDomain:
    "ruta-durango.firebaseapp.com",


  projectId:
    "ruta-durango",


  storageBucket:
    "ruta-durango.firebasestorage.app",


  messagingSenderId:
    "926695282668",


  appId:
    "1:926695282668:web:b7450658474db0ed9212c9"

};




const firebaseApp =
  initializeApp(firebaseConfig);




/** @type {import("firebase/auth").Auth} */
let auth;



if (Platform.OS === "web") {


  auth =
    getAuth(firebaseApp);


} else {


  auth =
    initializeAuth(
      firebaseApp,
      {
        persistence:
          getReactNativePersistence(
            AsyncStorage
          )
      }
    );


}



export {
  auth
};