import AsyncStorage from '@react-native-async-storage/async-storage';

/** Jednorazowe animacje (odsłona rąk, podsumowanie rundy): pamiętamy na urządzeniu, że już były. Przy błędzie pamięci nie pokazujemy. */
export const wasSeen = (key: string) => AsyncStorage.getItem(`seen:${key}`).then((v) => v === '1').catch(() => true);
export const markSeen = (key: string) => { AsyncStorage.setItem(`seen:${key}`, '1').catch(() => {}); };
