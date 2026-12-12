// AsyncStorage has no native module in Jest: use the package's own in-memory mock (BM-006).
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
