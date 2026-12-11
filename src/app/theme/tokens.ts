export const colors = {
  background: '#F8FAFC',
  surface: '#FFFFFF',
  border: '#E2E8F0',
  text: '#0F172A',
  textSecondary: '#64748B',
  accent: '#4F46E5',
  success: '#059669',
  error: '#DC2626',
  searchHighlight: '#FDE68A',
} as const;

export const typography = {
  fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  size: {
    caption: '0.75rem',
    secondary: '0.8125rem',
    body: '0.875rem',
    brand: '1rem',
    sectionHeading: '1.125rem',
    pageHeading: '1.75rem',
  },
  weight: { regular: 400, medium: 500, semibold: 600, bold: 700 },
  lineHeight: { heading: 1.25, body: 1.5 },
} as const;

export const spacingUnit = 4;

export const radii = { control: 8, panel: 10 } as const;

export const dimensions = {
  control: 36,
  progressTrack: 4,
  header: 64,
  workspace: 1280,
  collectionHeader: 52,
  brandMark: 32,
  emptyStateIcon: 48,
} as const;
