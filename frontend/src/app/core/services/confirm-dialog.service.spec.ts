import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { DialogService } from 'primeng/dynamicdialog';
import { ConfirmDialogService } from './confirm-dialog.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';

describe('ConfirmDialogService', () => {
  let service: ConfirmDialogService;
  let dialogServiceMock: {
    open: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    dialogServiceMock = {
      open: vi.fn().mockReturnValue({
        onClose: of(true),
      }),
    };

    TestBed.configureTestingModule({
      providers: [
        ConfirmDialogService,
        { provide: DialogService, useValue: dialogServiceMock },
      ],
    });

    service = TestBed.inject(ConfirmDialogService);
  });

  it('should open ConfirmDialogComponent via PrimeNG DialogService and emit true on confirm', () => {
    let result: boolean | undefined;
    service
      .confirm({
        title: 'Delete',
        message: 'Confirm deletion?',
        isDestructive: true,
      })
      .subscribe((confirmed) => {
        result = confirmed;
      });

    expect(dialogServiceMock.open).toHaveBeenCalledWith(
      ConfirmDialogComponent,
      expect.objectContaining({
        modal: true,
        showHeader: false,
        data: expect.objectContaining({
          title: 'Delete',
          message: 'Confirm deletion?',
          isDestructive: true,
        }),
      }),
    );
    expect(result).toBe(true);
  });

  it('should emit false when DialogService returns null or closes without confirmation', () => {
    dialogServiceMock.open.mockReturnValue(null);
    let result: boolean | undefined;

    service.confirm({ title: 'Delete', message: 'Confirm?' }).subscribe((confirmed) => {
      result = confirmed;
    });

    expect(result).toBe(false);
  });
});
