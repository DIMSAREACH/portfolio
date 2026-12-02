import { Injectable, signal, computed, inject } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { BilingualField, BilingualArrayField } from '../models';
import enTranslations from '../../../assets/i18n/en.json';
import khTranslations from '../../../assets/i18n/kh.json';

export type SupportedLanguage = 'en' | 'kh';

type TranslationDictionary = Record<string, unknown>;

@Injectable({
  providedIn: 'root',
})
export class LanguageService {
  private readonly document = inject(DOCUMENT);
  private readonly storageKey = 'portfolio_lang';
  private readonly translations: Record<SupportedLanguage, TranslationDictionary> = {
    en: enTranslations as TranslationDictionary,
    kh: khTranslations as TranslationDictionary,
  };

  /**
   * Signal holding currently active language code ('en' or 'kh')
   */
  public readonly currentLang = signal<SupportedLanguage>('en');

  /**
   * Computed boolean checking if current language is Khmer
   */
  public readonly isKhmer = computed<boolean>(() => this.currentLang() === 'kh');

  constructor() {
    this.initializeLanguage();
  }

  /**
   * Switch active language
   */
  public setLanguage(lang: SupportedLanguage): void {
    this.currentLang.set(lang);
    this.applyLanguage(lang);

    try {
      localStorage.setItem(this.storageKey, lang);
    } catch {
      /* ignore */
    }
  }

  /**
   * Toggle between English and Khmer
   */
  public toggleLanguage(): void {
    const nextLang: SupportedLanguage = this.currentLang() === 'en' ? 'kh' : 'en';
    this.setLanguage(nextLang);
  }

  /**
   * Helper to retrieve localized value from a bilingual text field
   */
  public getLocalizedText(field?: BilingualField | null): string {
    if (!field) {
      return '';
    }
    const lang = this.currentLang();
    return field[lang] || field.en || '';
  }

  /**
   * Helper to retrieve localized array of strings from a bilingual array field
   */
  public getLocalizedArray(field?: BilingualArrayField | null): string[] {
    if (!field) {
      return [];
    }
    const lang = this.currentLang();
    return field[lang]?.length ? field[lang] : field.en || [];
  }

  /**
   * Always initialize to English (clear any legacy Khmer preference in storage)
   */
  private initializeLanguage(): void {
    const initialLang: SupportedLanguage = 'en';
    try {
      localStorage.removeItem(this.storageKey);
    } catch {
      /* ignore */
    }

    this.currentLang.set(initialLang);
    this.applyLanguage(initialLang);
  }

  /**
   * Resolve a nested translation key from bundled dictionaries without runtime HTTP loader overhead
   */
  public translate(key: string, params?: Record<string, unknown>): string {
    const lang = this.currentLang();
    const resolved =
      this.lookupKey(this.translations[lang], key) ??
      this.lookupKey(this.translations.en, key);

    if (typeof resolved !== 'string') {
      return key;
    }

    if (!params) {
      return resolved;
    }

    return resolved.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, token: string) =>
      params[token] !== undefined ? String(params[token]) : match,
    );
  }

  private lookupKey(dict: TranslationDictionary, key: string): unknown {
    let current: unknown = dict;
    for (const part of key.split('.')) {
      if (current === null || typeof current !== 'object') {
        return undefined;
      }
      current = (current as Record<string, unknown>)[part];
    }
    return current;
  }

  /**
   * Update HTML lang attribute on document
   */
  private applyLanguage(lang: SupportedLanguage): void {
    if (this.document?.documentElement) {
      this.document.documentElement.lang = lang;
      this.document.documentElement.setAttribute('data-lang', lang);
      if (lang === 'kh') {
        this.document.documentElement.classList.add('lang-kh');
      } else {
        this.document.documentElement.classList.remove('lang-kh');
      }
    }
  }
}
