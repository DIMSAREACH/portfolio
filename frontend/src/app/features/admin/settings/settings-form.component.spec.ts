import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { SettingsFormComponent } from './settings-form.component';
import { PortfolioService } from '../../../core/services/portfolio.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { Settings, User } from '../../../core/models';

describe('SettingsFormComponent', () => {
  let component: SettingsFormComponent;
  let fixture: ComponentFixture<SettingsFormComponent>;
  let portfolioServiceMock: {
    getAdminSettings: ReturnType<typeof vi.fn>;
    updateAdminSettings: ReturnType<typeof vi.fn>;
  };
  let authServiceMock: {
    currentUser: ReturnType<typeof signal<User | null>>;
    changeEmail: ReturnType<typeof vi.fn>;
    changePassword: ReturnType<typeof vi.fn>;
  };
  let notificationServiceMock: {
    showSuccess: ReturnType<typeof vi.fn>;
    showError: ReturnType<typeof vi.fn>;
  };

  const mockSettings: Settings = {
    _id: 'settings-1',
    siteTitle: { en: 'Sareach Dim | Portfolio', kh: 'ឌឹម សារាជ | គេហទំព័រ' },
    siteDescription: { en: 'Cloud architect portfolio', kh: 'គេហទំព័រផ្ទាល់ខ្លួន' },
    enableCvDownload: true,
    enableContactForm: true,
    emailNotifications: true,
    notificationEmail: 'alert@example.com',
    maintenanceMode: false,
    cvDownloadCount: 0,
    createdAt: '2026-09-01T00:00:00Z',
    updatedAt: '2026-09-01T00:00:00Z',
  };

  beforeEach(async () => {
    portfolioServiceMock = {
      getAdminSettings: vi.fn().mockReturnValue(of({ success: true, data: mockSettings })),
      updateAdminSettings: vi.fn().mockReturnValue(of({ success: true, data: mockSettings })),
    };

    authServiceMock = {
      currentUser: signal<User | null>({
        _id: 'admin-1',
        email: 'admin@portfolio.dev',
        fullName: 'Dim Sareach',
        role: 'admin',
        isActive: true,
        createdAt: '2026-09-01T00:00:00Z',
        updatedAt: '2026-09-01T00:00:00Z',
      }),
      changeEmail: vi.fn().mockReturnValue(
        of({
          success: true,
          data: {
            accessToken: 'new-token',
            user: {
              _id: 'admin-1',
              email: 'new@portfolio.dev',
              fullName: 'Dim Sareach',
              role: 'admin',
              isActive: true,
              createdAt: '2026-09-01T00:00:00Z',
              updatedAt: '2026-09-01T00:00:00Z',
            },
          },
        }),
      ),
      changePassword: vi.fn().mockReturnValue(of({ success: true, data: null })),
    };

    notificationServiceMock = {
      showSuccess: vi.fn(),
      showError: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [SettingsFormComponent],
      providers: [
        provideRouter([]),
        { provide: PortfolioService, useValue: portfolioServiceMock },
        { provide: AuthService, useValue: authServiceMock },
        { provide: NotificationService, useValue: notificationServiceMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SettingsFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create and load settings on initialization', () => {
    expect(component).toBeTruthy();
    expect(portfolioServiceMock.getAdminSettings).toHaveBeenCalled();
    expect(component.settingsForm.get('siteTitle')?.value?.en).toBe('Sareach Dim | Portfolio');
    expect(component.settingsForm.get('enableCvDownload')?.value).toBe(true);
    expect(component.settingsForm.get('notificationEmail')?.value).toBe('alert@example.com');
  });

  it('should show error notification when loading settings fails', () => {
    portfolioServiceMock.getAdminSettings.mockReturnValue(throwError(() => new Error('Load failed')));
    component.loadSettings();
    expect(notificationServiceMock.showError).toHaveBeenCalledWith('Failed to load system settings.');
  });

  it('should prevent submission when form is invalid', () => {
    component.settingsForm.patchValue({
      siteTitle: { en: '', kh: '' },
      notificationEmail: 'invalid-email-format',
    });
    component.onSubmit();

    expect(notificationServiceMock.showError).toHaveBeenCalledWith('Please check form fields for errors.');
    expect(portfolioServiceMock.updateAdminSettings).not.toHaveBeenCalled();
  });

  it('should update settings successfully and show success alert', () => {
    component.onSubmit();

    expect(portfolioServiceMock.updateAdminSettings).toHaveBeenCalledWith(
      expect.objectContaining({
        enableCvDownload: true,
        enableContactForm: true,
        emailNotifications: true,
        notificationEmail: 'alert@example.com',
        maintenanceMode: false,
      }),
    );
    expect(notificationServiceMock.showSuccess).toHaveBeenCalledWith('Settings updated successfully!');
    expect(component.isSaving()).toBe(false);
  });

  it('should handle error when updating settings fails', () => {
    portfolioServiceMock.updateAdminSettings.mockReturnValue(
      throwError(() => ({ error: { message: 'Server error saving settings' } })),
    );

    component.onSubmit();

    expect(component.isSaving()).toBe(false);
    expect(notificationServiceMock.showError).toHaveBeenCalledWith('Server error saving settings');
  });

  it('should update login email successfully', () => {
    component.emailForm.patchValue({
      newEmail: 'new@portfolio.dev',
      currentPassword: 'CurrentPassword123!',
    });

    component.onChangeEmail();

    expect(authServiceMock.changeEmail).toHaveBeenCalledWith({
      newEmail: 'new@portfolio.dev',
      currentPassword: 'CurrentPassword123!',
    });
    expect(notificationServiceMock.showSuccess).toHaveBeenCalledWith('Login email updated successfully!');
    expect(component.isUpdatingEmail()).toBe(false);
  });

  it('should reject invalid login email form', () => {
    component.emailForm.patchValue({
      newEmail: 'not-an-email',
      currentPassword: '',
    });

    component.onChangeEmail();

    expect(authServiceMock.changeEmail).not.toHaveBeenCalled();
    expect(notificationServiceMock.showError).toHaveBeenCalled();
  });

  it('should update password when confirmation matches', () => {
    component.passwordForm.patchValue({
      currentPassword: 'CurrentPassword123!',
      newPassword: 'BrandNewPassword456!',
      confirmPassword: 'BrandNewPassword456!',
    });

    component.onChangePassword();

    expect(authServiceMock.changePassword).toHaveBeenCalledWith({
      currentPassword: 'CurrentPassword123!',
      newPassword: 'BrandNewPassword456!',
    });
    expect(notificationServiceMock.showSuccess).toHaveBeenCalledWith('Password updated successfully!');
    expect(component.isUpdatingPassword()).toBe(false);
  });

  it('should reject password change when passwords do not match', () => {
    component.passwordForm.patchValue({
      currentPassword: 'CurrentPassword123!',
      newPassword: 'BrandNewPassword456!',
      confirmPassword: 'DifferentPassword789!',
    });

    component.onChangePassword();

    expect(authServiceMock.changePassword).not.toHaveBeenCalled();
    expect(notificationServiceMock.showError).toHaveBeenCalledWith(
      'New password and confirmation do not match.',
    );
  });
});
