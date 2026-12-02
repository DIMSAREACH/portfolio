import { Injectable, inject } from '@angular/core';
import { Observable, map, of } from 'rxjs';
import { DialogService } from 'primeng/dynamicdialog';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '../../shared/components/confirm-dialog/confirm-dialog.component';

/**
 * Shared PrimeNG confirmation dialog service replacing Angular Material MatDialog.
 */
@Injectable({
  providedIn: 'root',
})
export class ConfirmDialogService {
  private readonly dialogService = inject(DialogService);

  public confirm(data: ConfirmDialogData): Observable<boolean> {
    const dialogRef = this.dialogService.open(ConfirmDialogComponent, {
      data,
      modal: true,
      closable: false,
      showHeader: false,
      dismissableMask: true,
      width: '28rem',
      breakpoints: { '640px': '92vw' },
      contentStyle: { padding: '0', background: 'transparent' },
      styleClass: 'border-0 bg-transparent shadow-none',
    });

    if (!dialogRef) {
      return of(false);
    }

    return dialogRef.onClose.pipe(map((confirmed) => Boolean(confirmed)));
  }
}
