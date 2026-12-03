import * as DocumentPicker from 'expo-document-picker';
import type { Attachment } from '../screens/VoiceAssistantScreen';

/**
 * Attach on 18 Voice assistant and 19 Type mode: opens the file picker for an
 * image or a PDF and returns the chosen file, or null when the user cancels.
 * Lives in lib so the screens stay free of native modules (tests inject onAttach).
 */
export async function pickAttachment(): Promise<Attachment | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['image/*', 'application/pdf'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || !result.assets?.length) return null;
  const file = result.assets[0];
  return { name: file.name, uri: file.uri, mimeType: file.mimeType ?? undefined };
}
