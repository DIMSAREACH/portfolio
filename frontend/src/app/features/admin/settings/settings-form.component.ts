import { Component, OnInit, OnDestroy, HostListener, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Subscription } from 'rxjs';
import { PortfolioService } from '../../../core/services/portfolio.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { LanguageService } from '../../../core/services/language.service';
import { Settings } from '../../../core/models';
import { BilingualFieldComponent } from '../shared';

@Component({
  selector: 'app-admin-settings-form',
  standalone: true,
  imports: [CommonModule, RouterLink, ReactiveFormsModule, BilingualFieldComponent],
  template: `
    <div class="w-full space-y-6 animate-fadeIn pb-12">
      <!-- Header -->
      <div>
        <div class="flex items-center gap-2">
          <span class="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400" [class.font-khmer]="isKhmer()">
            {{ isKhmer() ? 'ចំណូលចិត្តប្រព័ន្ធ' : 'System Preferences' }}
          </span>
        </div>
        <h1 class="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 tracking-tight" [class.font-khmer]="isKhmer()">
          {{ isKhmer() ? 'ការកំណត់គេហទំព័រ & ប្រព័ន្ធ' : 'Website & System Settings' }}
        </h1>
        <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5" [class.font-khmer]="isKhmer()">
            {{ isKhmer() ? 'កំណត់ទិន្នន័យ SEO សកល លក្ខណៈពិសេសប្រព័ន្ធ ការជូនដំណឹងតាមអ៊ីមែល និងកុងតាក់ថែទាំ។' : 'Configure global platform metadata, feature flags, email alerts, and maintenance switch.' }}
        </p>
      </div>

      <!-- Settings Form -->
      <form [formGroup]="settingsForm" (ngSubmit)="onSubmit()" class="space-y-8">
        <!-- Section 1: Global SEO & Titles -->
        <div class="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-6">
          <h2 class="text-sm font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 border-b border-slate-100 dark:border-slate-800 pb-3" [class.font-khmer]="isKhmer()">
            {{ isKhmer() ? 'ទិន្នន័យមេតាគេហទំព័រសកល & SEO' : 'Global Site Metadata & SEO' }}
          </h2>

          <div class="space-y-4">
            <app-bilingual-field
              label="Default Site Title"
              [required]="true"
              placeholderEn="e.g. Sareach Dim | Full-Stack Cloud Architect"
              placeholderKh="e.g. ឌឹម សារាជ | វិស្វករ Cloud និង Full-Stack"
              formControlName="siteTitle"
            ></app-bilingual-field>

            <app-bilingual-field
              label="Default Meta Description"
              fieldType="textarea"
              placeholderEn="Portfolio of Sareach Dim, specializing in scalable web systems..."
              placeholderKh="គេហទំព័រផ្ទាល់ខ្លួនរបស់ ឌឹម សារាជ..."
              formControlName="siteDescription"
              [rows]="3"
            ></app-bilingual-field>
          </div>
        </div>

        <!-- Section 2: Feature Flags & Controls -->
        <div class="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
          <h2 class="text-sm font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 border-b border-slate-100 dark:border-slate-800 pb-3">
            Platform Features & Public Toggles
          </h2>

          <div class="divide-y divide-slate-100 dark:divide-slate-800">
            <!-- CV Download Toggle -->
            <div class="py-4 flex items-center justify-between gap-4">
              <div>
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="block text-sm font-semibold text-slate-900 dark:text-white">Enable CV Download</span>
                  @if (hasCvFile()) {
                    <span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                      PDF Ready ({{ cvFileName() }})
                    </span>
                  } @else {
                    <a
                      routerLink="/admin/cv"
                      class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 hover:underline"
                    >
                      No PDF uploaded — Upload in CV Manager
                    </a>
                  }
                </div>
                <span class="text-xs text-slate-500 dark:text-slate-400">Display "Download CV" button on hero and about pages when a CV PDF is uploaded</span>
              </div>
              <label class="relative inline-flex items-center cursor-pointer ml-4 shrink-0">
                <input type="checkbox" formControlName="enableCvDownload" class="sr-only peer" />
                <div class="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600 dark:bg-slate-700"></div>
              </label>
            </div>

            <!-- Contact Form Toggle -->
            <div class="py-4 flex items-center justify-between">
              <div>
                <span class="block text-sm font-semibold text-slate-900 dark:text-white">Enable Contact Inquiries</span>
                <span class="text-xs text-slate-500 dark:text-slate-400">Allow visitors to send messages through the /contact page</span>
              </div>
              <label class="relative inline-flex items-center cursor-pointer ml-4">
                <input type="checkbox" formControlName="enableContactForm" class="sr-only peer" />
                <div class="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600 dark:bg-slate-700"></div>
              </label>
            </div>

            <!-- Email Notification Toggle -->
            <div class="py-4 flex items-center justify-between">
              <div>
                <span class="block text-sm font-semibold text-slate-900 dark:text-white">New Message Email Alerts</span>
                <span class="text-xs text-slate-500 dark:text-slate-400">Dispatch an immediate email when a new inquiry is submitted</span>
              </div>
              <label class="relative inline-flex items-center cursor-pointer ml-4">
                <input type="checkbox" formControlName="emailNotifications" class="sr-only peer" />
                <div class="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600 dark:bg-slate-700"></div>
              </label>
            </div>

            <!-- Maintenance Mode Toggle -->
            <div class="py-4 flex items-center justify-between">
              <div>
                <span class="block text-sm font-semibold text-slate-900 dark:text-white">Maintenance Mode</span>
                <span class="text-xs text-slate-500 dark:text-slate-400">Display "Under Maintenance" placeholder to non-admin visitors</span>
              </div>
              <label class="relative inline-flex items-center cursor-pointer ml-4">
                <input type="checkbox" formControlName="maintenanceMode" class="sr-only peer" />
                <div class="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-rose-600 dark:bg-slate-700"></div>
              </label>
            </div>
          </div>
        </div>

        <!-- Section 3: Notification Email Configuration -->
        <div class="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <h2 class="text-sm font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 border-b border-slate-100 dark:border-slate-800 pb-3">
            Admin Notification Address
          </h2>

          <div class="max-w-md space-y-1.5">
            <label for="settings-notif-email" class="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Inquiry Alert Destination Email
            </label>
            <input
              id="settings-notif-email"
              type="email"
              formControlName="notificationEmail"
              placeholder="admin@example.com"
              class="w-full px-4 py-2.5 text-sm rounded-xl min-h-[42px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">
              When email notifications are enabled, messages sent via the contact form will be forwarded here.
            </p>
          </div>
        </div>

        <!-- Action Controls -->
        <div class="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
          <button
            type="submit"
            [disabled]="isSaving()"
            class="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-sm hover:shadow transition-all disabled:opacity-50"
          >
            @if (isSaving()) {
              <svg class="animate-spin w-4 h-4 text-white" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
              </svg>
              <span>Updating Settings...</span>
            } @else {
              <span>Save System Settings</span>
            }
          </button>
        </div>
      </form>

      <!-- Section 4: Account Security (Change Login Email & Password) -->
      <div class="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-5">
        <div>
          <span class="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400" [class.font-khmer]="isKhmer()">
            {{ isKhmer() ? 'សុវត្ថិភាពគណនី' : 'Account Security' }}
          </span>
          <h2 class="text-xl font-extrabold text-slate-900 dark:text-white mt-0.5 tracking-tight" [class.font-khmer]="isKhmer()">
            {{ isKhmer() ? 'ប្តូរអ៊ីមែល និងពាក្យសម្ងាត់ចូលប្រើប្រាស់' : 'Admin Login Email & Password' }}
          </h2>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5" [class.font-khmer]="isKhmer()">
            {{ isKhmer() ? 'កែប្រែអ៊ីមែល ឬពាក្យសម្ងាត់សម្រាប់ចូលប្រើផ្ទាំងគ្រប់គ្រង។ តម្រូវឱ្យបញ្ជាក់ពាក្យសម្ងាត់បច្ចុប្បន្ន។' : 'Update the credentials used to sign in to this Admin Portal. Your current password is required to confirm changes.' }}
          </p>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <!-- Change Login Email Form -->
          <form
            [formGroup]="emailForm"
            (ngSubmit)="onChangeEmail()"
            class="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-7 border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-5"
          >
            <div class="space-y-4">
              <div class="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 class="text-sm font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400" [class.font-khmer]="isKhmer()">
                  {{ isKhmer() ? 'ប្តូរអ៊ីមែលចូលប្រើ' : 'Change Login Email' }}
                </h3>
                @if (currentLoginEmail()) {
                  <span class="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 truncate max-w-[200px]">
                    {{ currentLoginEmail() }}
                  </span>
                }
              </div>

              <div>
                <label for="security-new-email" class="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5" [class.font-khmer]="isKhmer()">
                  {{ isKhmer() ? 'អ៊ីមែលថ្មី' : 'New Login Email' }}
                </label>
                <input
                  id="security-new-email"
                  type="email"
                  formControlName="newEmail"
                  autocomplete="email"
                  placeholder="new-admin@example.com"
                  class="w-full px-4 py-2.5 text-sm rounded-xl min-h-[42px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label for="security-email-password" class="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5" [class.font-khmer]="isKhmer()">
                  {{ isKhmer() ? 'ពាក្យសម្ងាត់បច្ចុប្បន្ន' : 'Current Password' }}
                </label>
                <div class="relative">
                  <input
                    id="security-email-password"
                    [type]="showEmailPassword() ? 'text' : 'password'"
                    formControlName="currentPassword"
                    autocomplete="current-password"
                    placeholder="Enter current password to confirm"
                    class="w-full pl-4 pr-11 py-2.5 text-sm rounded-xl min-h-[42px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                  <button
                    type="button"
                    (click)="showEmailPassword.set(!showEmailPassword())"
                    class="absolute inset-y-0 right-0 px-3 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    [attr.aria-label]="showEmailPassword() ? 'Hide password' : 'Show password'"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                      @if (showEmailPassword()) {
                        <path stroke-linecap="round" stroke-linejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                      } @else {
                        <path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path stroke-linecap="round" stroke-linejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      }
                    </svg>
                  </button>
                </div>
              </div>
            </div>

            <div class="flex justify-end pt-2">
              <button
                type="submit"
                [disabled]="isUpdatingEmail()"
                class="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-sm transition-all disabled:opacity-50"
              >
                @if (isUpdatingEmail()) {
                  <svg class="animate-spin w-4 h-4 text-white" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
                  </svg>
                  <span>Updating Email...</span>
                } @else {
                  <span>Update Login Email</span>
                }
              </button>
            </div>
          </form>

          <!-- Change Password Form -->
          <form
            [formGroup]="passwordForm"
            (ngSubmit)="onChangePassword()"
            class="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-7 border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-5"
          >
            <div class="space-y-4">
              <div class="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 class="text-sm font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400" [class.font-khmer]="isKhmer()">
                  {{ isKhmer() ? 'ប្តូរពាក្យសម្ងាត់' : 'Change Password' }}
                </h3>
                <button
                  type="button"
                  (click)="showPasswords.set(!showPasswords())"
                  class="text-xs font-medium text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 transition-colors"
                >
                  {{ showPasswords() ? 'Hide' : 'Show' }}
                </button>
              </div>

              <div>
                <label for="security-current-password" class="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5" [class.font-khmer]="isKhmer()">
                  {{ isKhmer() ? 'ពាក្យសម្ងាត់បច្ចុប្បន្ន' : 'Current Password' }}
                </label>
                <input
                  id="security-current-password"
                  [type]="showPasswords() ? 'text' : 'password'"
                  formControlName="currentPassword"
                  autocomplete="current-password"
                  placeholder="Enter current password"
                  class="w-full px-4 py-2.5 text-sm rounded-xl min-h-[42px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label for="security-new-password" class="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5" [class.font-khmer]="isKhmer()">
                  {{ isKhmer() ? 'ពាក្យសម្ងាត់ថ្មី (យ៉ាងតិច ៨ តួអក្សរ)' : 'New Password (min 8 characters)' }}
                </label>
                <input
                  id="security-new-password"
                  [type]="showPasswords() ? 'text' : 'password'"
                  formControlName="newPassword"
                  autocomplete="new-password"
                  placeholder="At least 8 characters"
                  class="w-full px-4 py-2.5 text-sm rounded-xl min-h-[42px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label for="security-confirm-password" class="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5" [class.font-khmer]="isKhmer()">
                  {{ isKhmer() ? 'បញ្ជាក់ពាក្យសម្ងាត់ថ្មី' : 'Confirm New Password' }}
                </label>
                <input
                  id="security-confirm-password"
                  [type]="showPasswords() ? 'text' : 'password'"
                  formControlName="confirmPassword"
                  autocomplete="new-password"
                  placeholder="Re-enter new password"
                  class="w-full px-4 py-2.5 text-sm rounded-xl min-h-[42px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            <div class="flex justify-end pt-2">
              <button
                type="submit"
                [disabled]="isUpdatingPassword()"
                class="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-700 rounded-xl shadow-sm transition-all disabled:opacity-50"
              >
                @if (isUpdatingPassword()) {
                  <svg class="animate-spin w-4 h-4 text-white" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
                  </svg>
                  <span>Updating Password...</span>
                } @else {
                  <span>Update Password</span>
                }
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `,
})
export class SettingsFormComponent implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly portfolioService = inject(PortfolioService);
  private readonly authService = inject(AuthService, { optional: true });
  private readonly notificationService = inject(NotificationService);
  public readonly languageService = inject(LanguageService, { optional: true });
  public readonly isKhmer = computed(() => this.languageService?.isKhmer() ?? false);
  public readonly currentLoginEmail = computed(() => this.authService?.currentUser()?.email || '');
  private syncSub?: Subscription;
  private lastFocusReloadAt = 0;

  public readonly isSaving = signal<boolean>(false);
  public readonly isUpdatingEmail = signal<boolean>(false);
  public readonly isUpdatingPassword = signal<boolean>(false);
  public readonly showEmailPassword = signal<boolean>(false);
  public readonly showPasswords = signal<boolean>(false);
  public readonly hasCvFile = signal<boolean>(false);
  public readonly cvFileName = signal<string>('CV.pdf');

  public readonly settingsForm: FormGroup = this.fb.group({
    siteTitle: [{ en: '', kh: '' }, Validators.required],
    siteDescription: [{ en: '', kh: '' }],
    enableCvDownload: [true],
    enableContactForm: [true],
    emailNotifications: [false],
    notificationEmail: ['', [Validators.email]],
    maintenanceMode: [false],
  });

  public readonly emailForm: FormGroup = this.fb.group({
    newEmail: ['', [Validators.required, Validators.email]],
    currentPassword: ['', [Validators.required]],
  });

  public readonly passwordForm: FormGroup = this.fb.group({
    currentPassword: ['', [Validators.required]],
    newPassword: ['', [Validators.required, Validators.minLength(8)]],
    confirmPassword: ['', [Validators.required]],
  });

  public ngOnInit(): void {
    this.loadSettings();
    if (this.portfolioService?.dataMutated$) {
      this.syncSub = this.portfolioService.dataMutated$.subscribe((mutation) => {
        if (!mutation.type || mutation.type === 'settings') {
          this.loadSettings();
        }
      });
    }
  }

  @HostListener('window:focus')
  public onWindowFocus(): void {
    const now = Date.now();
    if (this.settingsForm.dirty || now - this.lastFocusReloadAt < 60_000) {
      return;
    }
    this.lastFocusReloadAt = now;
    this.loadSettings();
  }

  public ngOnDestroy(): void {
    this.syncSub?.unsubscribe();
  }

  public loadSettings(): void {
    this.portfolioService.getAdminSettings().subscribe({
      next: (res) => {
        const s = res.data;
        if (!s) return;

        this.hasCvFile.set(Boolean(s.cvFile?.url));
        this.cvFileName.set(s.cvFile?.fileName || 'CV.pdf');

        this.settingsForm.patchValue({
          siteTitle: s.siteTitle || { en: '', kh: '' },
          siteDescription: s.siteDescription || { en: '', kh: '' },
          enableCvDownload: s.enableCvDownload !== false,
          enableContactForm: s.enableContactForm !== false,
          emailNotifications: !!s.emailNotifications,
          notificationEmail: s.notificationEmail || '',
          maintenanceMode: !!s.maintenanceMode,
        });
      },
      error: () => {
        this.notificationService.showError('Failed to load system settings.');
      },
    });
  }

  public onSubmit(): void {
    const formVal = this.settingsForm.value;
    if (this.settingsForm.invalid || !formVal.siteTitle?.en?.trim()) {
      this.notificationService.showError('Please check form fields for errors.');
      return;
    }

    this.isSaving.set(true);

    const payload: Partial<Settings> = {
      siteTitle: {
        en: formVal.siteTitle.en.trim(),
        kh: formVal.siteTitle.kh?.trim() || formVal.siteTitle.en.trim(),
      },
      siteDescription: formVal.siteDescription
        ? {
            en: formVal.siteDescription.en?.trim() || '',
            kh: formVal.siteDescription.kh?.trim() || formVal.siteDescription.en?.trim() || '',
          }
        : undefined,
      enableCvDownload: !!formVal.enableCvDownload,
      enableContactForm: !!formVal.enableContactForm,
      emailNotifications: !!formVal.emailNotifications,
      notificationEmail: formVal.notificationEmail?.trim() ?? '',
      maintenanceMode: !!formVal.maintenanceMode,
    };

    this.portfolioService.updateAdminSettings(payload).subscribe({
      next: () => {
        this.isSaving.set(false);
        this.settingsForm.markAsPristine();
        this.notificationService.showSuccess('Settings updated successfully!');
      },
      error: (err) => {
        this.isSaving.set(false);
        this.notificationService.showError(err?.error?.message || 'Failed to update settings.');
      },
    });
  }

  public onChangeEmail(): void {
    if (!this.authService) {
      return;
    }

    if (this.emailForm.invalid) {
      this.emailForm.markAllAsTouched();
      this.notificationService.showError('Please enter a valid new email and your current password.');
      return;
    }

    const { newEmail, currentPassword } = this.emailForm.value;
    this.isUpdatingEmail.set(true);

    this.authService
      .changeEmail({
        newEmail: String(newEmail).trim(),
        currentPassword: String(currentPassword),
      })
      .subscribe({
        next: () => {
          this.isUpdatingEmail.set(false);
          this.emailForm.reset();
          this.notificationService.showSuccess('Login email updated successfully!');
        },
        error: (err) => {
          this.isUpdatingEmail.set(false);
          this.notificationService.showError(err?.error?.message || 'Failed to update login email.');
        },
      });
  }

  public onChangePassword(): void {
    if (!this.authService) {
      return;
    }

    const { currentPassword, newPassword, confirmPassword } = this.passwordForm.value;
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      this.notificationService.showError(
        'Please enter your current password and a new password (minimum 8 characters).',
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      this.notificationService.showError('New password and confirmation do not match.');
      return;
    }

    this.isUpdatingPassword.set(true);

    this.authService
      .changePassword({
        currentPassword: String(currentPassword),
        newPassword: String(newPassword),
      })
      .subscribe({
        next: () => {
          this.isUpdatingPassword.set(false);
          this.passwordForm.reset();
          this.notificationService.showSuccess('Password updated successfully!');
        },
        error: (err) => {
          this.isUpdatingPassword.set(false);
          this.notificationService.showError(err?.error?.message || 'Failed to update password.');
        },
      });
  }
}
