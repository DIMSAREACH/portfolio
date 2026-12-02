import { Component, OnInit, OnDestroy, HostListener, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { PortfolioService } from '../../../core/services/portfolio.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmDialogService } from '../../../core/services/confirm-dialog.service';
import { LanguageService } from '../../../core/services/language.service';
import { Message } from '../../../core/models';

@Component({
  selector: 'app-admin-message-list',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="space-y-6 animate-fadeIn pb-12">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div class="flex items-center gap-2">
            <span class="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400" [class.font-khmer]="isKhmer()">
              {{ isKhmer() ? 'មជ្ឈមណ្ឌលសារសាកសួរ' : 'Communication Center' }}
            </span>
            @if (unreadCount() > 0) {
              <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-500 text-white animate-pulse" [class.font-khmer]="isKhmer()">
                {{ unreadCount() }} {{ isKhmer() ? 'មិនទាន់អាន' : 'Unread' }}
              </span>
            }
          </div>
          <h1 class="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 tracking-tight" [class.font-khmer]="isKhmer()">
            {{ isKhmer() ? 'សារទំនាក់ទំនង & សំណើសាកសួរ' : 'Inquiries & Contact Messages' }}
          </h1>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5" [class.font-khmer]="isKhmer()">
            {{ isKhmer() ? 'គ្រប់គ្រងសារសាកសួរ ការពិគ្រោះយោបល់គម្រោង និងសំណើការងារពីគេហទំព័រផលប័ត្រ។' : 'Manage inquiries, project consultations, and hire requests submitted from your public portfolio.' }}
          </p>
        </div>
      </div>

      <!-- Main Messages Container -->
      <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden">
        <!-- Filter Toolbar -->
        <div class="p-4 border-b border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div class="relative w-full sm:w-80">
            <input
              type="text"
              [(ngModel)]="searchQuery"
              (ngModelChange)="onSearchChange()"
              [placeholder]="isKhmer() ? 'ស្វែងរកអ្នកផ្ញើ, ប្រធានបទ...' : 'Search sender, subject...'"
              [class.font-khmer]="isKhmer()"
              class="w-full pl-10 pr-4 py-2.5 min-h-[42px] text-sm rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            <svg class="w-4 h-4 text-slate-400 absolute left-3.5 top-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>

          <!-- Status Filters -->
          <div class="flex items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              (click)="onFilterChange('all')"
              class="px-4 py-2 min-h-[38px] text-xs font-semibold rounded-xl transition-all cursor-pointer"
              [class.font-khmer]="isKhmer()"
              [class.bg-indigo-600]="activeFilter() === 'all'"
              [class.text-white]="activeFilter() === 'all'"
              [class.bg-slate-100]="activeFilter() !== 'all'"
              [class.dark:bg-slate-800]="activeFilter() !== 'all'"
              [class.text-slate-600]="activeFilter() !== 'all'"
              [class.dark:text-slate-300]="activeFilter() !== 'all'"
            >
              {{ isKhmer() ? 'សារទាំងអស់' : 'All Messages' }}
            </button>
            <button
              type="button"
              (click)="onFilterChange('unread')"
              class="px-4 py-2 min-h-[38px] text-xs font-semibold rounded-xl transition-all cursor-pointer"
              [class.font-khmer]="isKhmer()"
              [class.bg-indigo-600]="activeFilter() === 'unread'"
              [class.text-white]="activeFilter() === 'unread'"
              [class.bg-slate-100]="activeFilter() !== 'unread'"
              [class.dark:bg-slate-800]="activeFilter() !== 'unread'"
              [class.text-slate-600]="activeFilter() !== 'unread'"
              [class.dark:text-slate-300]="activeFilter() !== 'unread'"
            >
              {{ isKhmer() ? 'មិនទាន់អាន' : 'Unread Only' }}
            </button>
            <button
              type="button"
              (click)="onFilterChange('read')"
              class="px-4 py-2 min-h-[38px] text-xs font-semibold rounded-xl transition-all cursor-pointer"
              [class.font-khmer]="isKhmer()"
              [class.bg-indigo-600]="activeFilter() === 'read'"
              [class.text-white]="activeFilter() === 'read'"
              [class.bg-slate-100]="activeFilter() !== 'read'"
              [class.dark:bg-slate-800]="activeFilter() !== 'read'"
              [class.text-slate-600]="activeFilter() !== 'read'"
              [class.dark:text-slate-300]="activeFilter() !== 'read'"
            >
              {{ isKhmer() ? 'បានអាន' : 'Read' }}
            </button>
          </div>
        </div>

        <!-- Table -->
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse" aria-label="Contact Inquiries Table">
            <thead>
              <tr class="bg-slate-50/75 dark:bg-slate-800/50 border-b border-slate-200/80 dark:border-slate-800 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400" [class.font-khmer]="isKhmer()">
                <th scope="col" class="px-6 py-4">{{ isKhmer() ? 'ស្ថានភាព' : 'Status' }}</th>
                <th scope="col" class="px-6 py-4">{{ isKhmer() ? 'អ្នកផ្ញើ' : 'Sender' }}</th>
                <th scope="col" class="px-6 py-4">{{ isKhmer() ? 'ប្រធានបទ & សារ' : 'Subject & Message Preview' }}</th>
                <th scope="col" class="px-6 py-4">{{ isKhmer() ? 'កាលបរិច្ឆេទ' : 'Received Date' }}</th>
                <th scope="col" class="px-6 py-4 text-right">{{ isKhmer() ? 'សកម្មភាព' : 'Actions' }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 dark:divide-slate-800/60 text-sm">
              @if (isLoading()) {
                @for (_ of [1, 2, 3]; track $index) {
                  <tr class="animate-pulse">
                    <td class="px-6 py-4"><div class="h-4 bg-slate-200 dark:bg-slate-700 rounded-full w-12"></div></td>
                    <td class="px-6 py-4"><div class="h-4 bg-slate-200 dark:bg-slate-700 rounded w-32"></div></td>
                    <td class="px-6 py-4"><div class="h-4 bg-slate-200 dark:bg-slate-700 rounded w-64"></div></td>
                    <td class="px-6 py-4"><div class="h-4 bg-slate-200 dark:bg-slate-700 rounded w-24"></div></td>
                    <td class="px-6 py-4 text-right"><div class="h-4 bg-slate-200 dark:bg-slate-700 rounded w-16 ml-auto"></div></td>
                  </tr>
                }
              } @else if (messages().length === 0) {
                <tr>
                  <td colspan="5" class="px-6 py-12 text-center text-slate-400">
                    No inquiries found.
                  </td>
                </tr>
              } @else {
                @for (msg of messages(); track msg._id) {
                  <tr
                    class="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                    [class.bg-indigo-50/20]="!msg.isRead"
                    [class.dark:bg-indigo-950/20]="!msg.isRead"
                    (click)="openDetail(msg)"
                  >
                    <!-- Read/Unread Status Indicator -->
                    <td class="px-6 py-4 whitespace-nowrap">
                      <div class="flex flex-col items-start gap-1">
                        @if (!msg.isRead) {
                          <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                            <span class="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
                            Unread
                          </span>
                        } @else {
                          <span class="text-slate-400 text-xs font-medium">Read</span>
                        }
                        @if (msg.emailDeliveryStatus === 'failed') {
                          <span
                            class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800"
                            [title]="msg.emailDeliveryError || 'Email alert delivery failed'"
                          >
                            Alert Failed
                          </span>
                        } @else if (msg.emailDeliveryStatus === 'sent') {
                          <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-800/60">
                            Alert Sent
                          </span>
                        }
                      </div>
                    </td>

                    <!-- Sender Name & Email -->
                    <td class="px-6 py-4 whitespace-nowrap">
                      <div class="font-bold text-sm text-slate-900 dark:text-white" [class.font-black]="!msg.isRead">
                        {{ msg.name }}
                      </div>
                      <div class="text-xs text-slate-400 mt-0.5">{{ msg.email }}</div>
                    </td>

                    <!-- Subject & Preview -->
                    <td class="px-6 py-4 max-w-md">
                      <div class="font-semibold text-sm text-slate-800 dark:text-slate-200 truncate">
                        {{ msg.subject }}
                      </div>
                      <div class="text-xs text-slate-400 line-clamp-1 mt-0.5">
                        {{ msg.message }}
                      </div>
                    </td>

                    <!-- Date -->
                    <td class="px-6 py-4 whitespace-nowrap text-sm text-slate-500 dark:text-slate-400">
                      {{ msg.createdAt | date: 'mediumDate' }}
                    </td>

                    <!-- Actions -->
                    <td class="px-6 py-4 text-right whitespace-nowrap" (click)="$event.stopPropagation()">
                      <div class="inline-flex items-center gap-1.5">
                        <!-- Toggle Read/Unread -->
                        <button
                          type="button"
                          (click)="toggleReadStatus(msg)"
                          class="w-8 h-8 rounded-lg flex items-center justify-center border transition-all duration-150 cursor-pointer shadow-2xs hover:shadow-xs hover:scale-105 active:scale-95"
                          [class.bg-slate-50]="msg.isRead"
                          [class.text-slate-500]="msg.isRead"
                          [class.border-slate-200/80]="msg.isRead"
                          [class.hover:bg-slate-100]="msg.isRead"
                          [class.hover:text-slate-700]="msg.isRead"
                          [class.dark:bg-slate-800/60]="msg.isRead"
                          [class.dark:text-slate-400]="msg.isRead"
                          [class.dark:border-slate-700/80]="msg.isRead"
                          [class.bg-indigo-50]="!msg.isRead"
                          [class.text-indigo-600]="!msg.isRead"
                          [class.border-indigo-200/80]="!msg.isRead"
                          [class.hover:bg-indigo-100]="!msg.isRead"
                          [class.hover:text-indigo-700]="!msg.isRead"
                          [class.dark:bg-indigo-950/40]="!msg.isRead"
                          [class.dark:text-indigo-400]="!msg.isRead"
                          [class.dark:border-indigo-800/60]="!msg.isRead"
                          [title]="msg.isRead ? 'Mark as Unread' : 'Mark as Read'"
                          [attr.aria-label]="msg.isRead ? 'Mark as Unread' : 'Mark as Read'"
                        >
                          @if (msg.isRead) {
                            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                            </svg>
                          } @else {
                            <svg class="w-4 h-4 text-indigo-600 dark:text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" d="M3 19v-8.93a2 2 0 01.89-1.664l7-4.666a2 2 0 012.22 0l7 4.666A2 2 0 0121 10.07V19M3 19a2 2 0 002 2h14a2 2 0 002-2M3 19l6.75-4.5M21 19l-6.75-4.5m0 0l-1.14.76a2 2 0 01-2.22 0l-1.14-.76" />
                            </svg>
                          }
                        </button>

                        <!-- Delete -->
                        <button
                          type="button"
                          (click)="onDelete(msg)"
                          class="w-8 h-8 rounded-lg flex items-center justify-center bg-rose-50 text-rose-600 border border-rose-200/80 hover:bg-rose-100 hover:text-rose-700 hover:border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800/60 dark:hover:bg-rose-900/60 dark:hover:text-rose-300 transition-all duration-150 cursor-pointer shadow-2xs hover:shadow-xs hover:scale-105 active:scale-95"
                          title="Delete Message"
                          aria-label="Delete message"
                        >
                          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>
      </div>

      <!-- Detail Modal -->
      @if (selectedMessage()) {
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
          <div class="bg-white dark:bg-slate-900 rounded-3xl max-w-xl w-full p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-6">
            <div class="flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <span class="text-xs font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
                  Inquiry Details
                </span>
                <h2 class="text-xl font-black text-slate-900 dark:text-white mt-1">
                  {{ selectedMessage()?.subject }}
                </h2>
              </div>
              <button
                type="button"
                (click)="selectedMessage.set(null)"
                class="p-1 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-2xl leading-none cursor-pointer"
                aria-label="Close dialog"
              >
                &times;
              </button>
            </div>

            <!-- Sender info card -->
            <div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 flex items-center justify-between text-sm">
              <div>
                <span class="block font-bold text-slate-900 dark:text-white">{{ selectedMessage()?.name }}</span>
                <a [href]="'mailto:' + selectedMessage()?.email" class="text-indigo-600 dark:text-indigo-400 hover:underline text-xs">
                  {{ selectedMessage()?.email }}
                </a>
              </div>
              <div class="text-right text-slate-400 text-xs">
                <div>{{ selectedMessage()?.createdAt | date: 'medium' }}</div>
                @if (selectedMessage()?.ipAddress) {
                  <div class="font-mono text-xs mt-0.5">IP: {{ selectedMessage()?.ipAddress }}</div>
                }
              </div>
            </div>

            <!-- Full Message Body -->
            <div class="space-y-2">
              <h3 class="text-sm font-bold text-slate-700 dark:text-slate-300">Message Body:</h3>
              <div class="p-4 rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                {{ selectedMessage()?.message }}
              </div>
            </div>

            @if (selectedMessage()?.emailDeliveryStatus; as deliveryStatus) {
              <div
                class="p-3 rounded-xl border text-xs flex items-start justify-between gap-2"
                [class.bg-rose-50]="deliveryStatus === 'failed'"
                [class.dark:bg-rose-950/30]="deliveryStatus === 'failed'"
                [class.border-rose-200]="deliveryStatus === 'failed'"
                [class.dark:border-rose-900/50]="deliveryStatus === 'failed'"
                [class.text-rose-700]="deliveryStatus === 'failed'"
                [class.dark:text-rose-300]="deliveryStatus === 'failed'"
                [class.bg-slate-50]="deliveryStatus !== 'failed'"
                [class.dark:bg-slate-800/40]="deliveryStatus !== 'failed'"
                [class.border-slate-200]="deliveryStatus !== 'failed'"
                [class.dark:border-slate-700]="deliveryStatus !== 'failed'"
                [class.text-slate-600]="deliveryStatus !== 'failed'"
                [class.dark:text-slate-300]="deliveryStatus !== 'failed'"
              >
                <div>
                  <span class="font-bold">Email Notification Status:</span>
                  <span class="ml-1 capitalize">{{ deliveryStatus }}</span>
                  @if (selectedMessage()?.emailDeliveryError) {
                    <p class="mt-1 font-mono text-[11px] opacity-90 break-all">
                      {{ selectedMessage()?.emailDeliveryError }}
                    </p>
                  }
                </div>
              </div>
            }

            <!-- Action buttons in modal -->
            <div class="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800">
              <a
                [href]="'mailto:' + selectedMessage()?.email + '?subject=Re: ' + selectedMessage()?.subject"
                class="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-all"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
                <span>Reply by Email</span>
              </a>

              <button
                type="button"
                (click)="selectedMessage.set(null)"
                class="px-5 py-2.5 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class MessageListComponent implements OnInit, OnDestroy {
  private readonly portfolioService = inject(PortfolioService);
  private readonly notificationService = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  public readonly languageService = inject(LanguageService, { optional: true });
  public readonly isKhmer = computed(() => this.languageService?.isKhmer() ?? false);
  private syncSub?: Subscription;

  public readonly messages = signal<Message[]>([]);
  public readonly isLoading = signal<boolean>(true);
  public readonly activeFilter = signal<'all' | 'unread' | 'read'>('all');
  public readonly selectedMessage = signal<Message | null>(null);
  public readonly unreadCount = signal<number>(0);

  public searchQuery = '';

  public ngOnInit(): void {
    this.loadMessages();
    if (this.portfolioService?.dataMutated$) {
      this.syncSub = this.portfolioService.dataMutated$.subscribe((mutation) => {
        if (!mutation.type || mutation.type === 'message') {
          this.loadMessages();
        }
      });
    }
  }

  @HostListener('window:focus')
  public onWindowFocus(): void {
    this.loadMessages();
  }

  public ngOnDestroy(): void {
    this.syncSub?.unsubscribe();
  }

  public loadMessages(): void {
    this.isLoading.set(true);

    const params: {
      search?: string;
      isRead?: boolean;
    } = {};

    if (this.searchQuery.trim()) {
      params.search = this.searchQuery.trim();
    }

    if (this.activeFilter() === 'unread') {
      params.isRead = false;
    } else if (this.activeFilter() === 'read') {
      params.isRead = true;
    }

    this.portfolioService.getAdminMessages(params).subscribe({
      next: (res) => {
        const items = res.data.items || [];
        this.messages.set(items);
        this.unreadCount.set(items.filter((m) => !m.isRead).length);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        this.notificationService.showError('Failed to load inquiries.');
      },
    });
  }

  public onSearchChange(): void {
    this.loadMessages();
  }

  public onFilterChange(filter: 'all' | 'unread' | 'read'): void {
    this.activeFilter.set(filter);
    this.loadMessages();
  }

  public openDetail(msg: Message): void {
    this.selectedMessage.set(msg);
    if (!msg.isRead) {
      this.portfolioService.markAdminMessageAsRead(msg._id).subscribe({
        next: () => {
          msg.isRead = true;
          this.unreadCount.update((c) => Math.max(0, c - 1));
        },
      });
    }
  }

  public toggleReadStatus(msg: Message): void {
    if (msg.isRead) {
      this.portfolioService.markAdminMessageAsUnread(msg._id).subscribe({
        next: () => {
          msg.isRead = false;
          this.unreadCount.update((c) => c + 1);
          this.notificationService.showSuccess('Marked as unread.');
        },
        error: () => this.notificationService.showError('Failed to update message status.'),
      });
    } else {
      this.portfolioService.markAdminMessageAsRead(msg._id).subscribe({
        next: () => {
          msg.isRead = true;
          this.unreadCount.update((c) => Math.max(0, c - 1));
          this.notificationService.showSuccess('Marked as read.');
        },
        error: () => this.notificationService.showError('Failed to update message status.'),
      });
    }
  }

  public onDelete(msg: Message): void {
    this.confirmDialog
      .confirm({
        title: 'Delete Message',
        message: `Are you sure you want to permanently delete inquiry from "${msg.name}"?`,
        confirmText: 'Yes, Delete',
        cancelText: 'Cancel',
        isDestructive: true,
      })
      .subscribe((confirmed: boolean) => {
      if (confirmed) {
        this.portfolioService.deleteAdminMessage(msg._id).subscribe({
          next: () => {
            this.notificationService.showSuccess('Message deleted successfully.');
            if (this.selectedMessage()?._id === msg._id) {
              this.selectedMessage.set(null);
            }
            this.loadMessages();
          },
          error: (err) => {
            this.notificationService.showError(err?.error?.message || 'Failed to delete message.');
          },
        });
      }
    });
  }
}
