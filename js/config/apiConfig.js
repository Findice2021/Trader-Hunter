/**
 * apiConfig.js - Single Source of Truth for Firebase configuration,
 * external API endpoints, and standardized network timeout constants.
 */
export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyDDd8sy4BhNsYshAzcWaAOwdpX6NkXDSU8",
  authDomain: "findice-5e064.firebaseapp.com",
  databaseURL: "https://findice-5e064-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "findice-5e064",
  storageBucket: "findice-5e064.appspot.com",
  messagingSenderId: "134132059445",
  appId: "1:134132059445:web:291101d57d139ec72e907c",
  measurementId: "G-VYRDV7MJ92"
};

export const API_ENDPOINTS = {
  PUBLIC_IP: 'https://api.ipify.org?format=json',
  VERSION_MANIFEST: 'version.json'
};

export const NETWORK_TIMEOUTS = {
  FIRESTORE_MS: 8000,
  RTDB_MS: 8000,
  PUBLIC_IP_MS: 2500,
  VERSION_CHECK_MS: 3000,
  CACHE_REFRESH_MS: 4000
};
