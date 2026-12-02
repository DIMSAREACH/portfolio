import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { SkillsGlobe3dComponent } from './skills-globe-3d.component';
import { LanguageService, SupportedLanguage } from '../../../core/services/language.service';
import { Skill } from '../../../core/models';

describe('SkillsGlobe3dComponent', () => {
  let component: SkillsGlobe3dComponent;
  let fixture: ComponentFixture<SkillsGlobe3dComponent>;

  const mockSkills: Skill[] = [
    {
      _id: 's1',
      name: 'Angular',
      category: { en: 'Frontend', kh: 'ផ្នែកខាងមុខ' },
      order: 1,
      isVisible: true,
    },
    {
      _id: 's2',
      name: 'Node.js',
      category: { en: 'Backend', kh: 'ផ្នែកខាងក្រោយ' },
      order: 2,
      isVisible: true,
    },
    {
      _id: 's3',
      name: 'MongoDB',
      category: { en: 'Database', kh: 'មូលដ្ឋានទិន្នន័យ' },
      order: 3,
      isVisible: true,
    },
  ];

  beforeEach(async () => {
    const languageServiceMock = {
      currentLang: signal<SupportedLanguage>('en'),
      isKhmer: signal(false),
    };

    await TestBed.configureTestingModule({
      imports: [SkillsGlobe3dComponent],
      providers: [{ provide: LanguageService, useValue: languageServiceMock }],
    }).compileComponents();

    fixture = TestBed.createComponent(SkillsGlobe3dComponent);
    component = fixture.componentInstance;
    component.skills = mockSkills;
    component.ngOnChanges({
      skills: {
        currentValue: mockSkills,
        previousValue: [],
        firstChange: true,
        isFirstChange: () => true,
      },
    });
    fixture.detectChanges();
  });

  it('should create and distribute skills across 3D sphere nodes', () => {
    expect(component).toBeTruthy();
    expect(component.sphereNodes().length).toBe(3);

    const pills = fixture.nativeElement.querySelectorAll('.skill-globe-pill');
    expect(pills.length).toBe(3);
  });

  it('should emit skillSelected when a skill pill is clicked', () => {
    const emitSpy = vi.spyOn(component.skillSelected, 'emit');
    const firstPill = fixture.nativeElement.querySelector('.skill-globe-pill') as HTMLButtonElement;
    firstPill.click();

    expect(emitSpy).toHaveBeenCalledWith(mockSkills[0]);
    expect(component.activeSkillName()).toBe('Angular');
  });

  it('should toggle auto-rotation and reset orientation safely', () => {
    const initial = component.isAutoRotating();
    component.toggleAutoRotate();
    expect(component.isAutoRotating()).toBe(!initial);

    expect(() => component.resetOrientation()).not.toThrow();
  });
});
