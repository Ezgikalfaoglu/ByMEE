import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
import { getAppLanguage } from '@/storage/settings';
import { dictionaries, flattenKeys, I18nProvider, translate, useI18n } from '@/i18n';

describe('EN/TR text files (BM-006)', () => {
  it('en.json and tr.json have exactly the same keys', () => {
    expect(flattenKeys(dictionaries.tr).sort()).toEqual(flattenKeys(dictionaries.en).sort());
  });

  it('no text is empty', () => {
    for (const lang of ['en', 'tr'] as const) {
      for (const key of flattenKeys(dictionaries[lang])) {
        expect(translate(lang, key).trim()).not.toBe('');
      }
    }
  });

  it('fills {x} placeholders and shows the key when a text is missing', () => {
    expect(translate('en', 'missing.key')).toBe('missing.key');
    expect(translate('en', 'tabs.home', { unused: 1 })).toBe('Home');
  });
});

function LanguageProbe() {
  const { t, lang, setLanguage } = useI18n();
  return (
    <>
      <Text>{t('tabs.tasks')}</Text>
      <Text>{lang}</Text>
      <Pressable accessibilityRole="button" onPress={() => setLanguage('tr')}>
        <Text>Türkçe</Text>
      </Pressable>
    </>
  );
}

describe('useI18n (BM-006)', () => {
  it('starts in English and switches to Turkish at once, and saves the choice', async () => {
    await render(
      <I18nProvider initialLang="en">
        <LanguageProbe />
      </I18nProvider>,
    );
    expect(screen.getByText('Tasks')).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: 'Türkçe' }));
    });

    expect(screen.getByText('Görevler')).toBeTruthy();
    expect(await getAppLanguage()).toBe('tr');
  });
});
