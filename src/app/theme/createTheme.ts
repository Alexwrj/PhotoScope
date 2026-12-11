import { alpha, createTheme } from '@mui/material/styles';
import { colors, dimensions, radii, spacingUnit, typography } from './tokens';

const { size, weight, lineHeight } = typography;

export const theme = createTheme({
  cssVariables: { cssVarPrefix: 'cardscope' },
  palette: {
    mode: 'light',
    background: { default: colors.background, paper: colors.surface },
    text: { primary: colors.text, secondary: colors.textSecondary },
    divider: colors.border,
    primary: { main: colors.accent, contrastText: colors.surface },
    success: { main: colors.success },
    error: { main: colors.error },
  },
  typography: {
    fontFamily: typography.fontFamily,
    fontSize: 14,
    fontWeightRegular: weight.regular,
    fontWeightMedium: weight.medium,
    fontWeightBold: weight.bold,
    h1: {
      fontSize: size.pageHeading,
      fontWeight: weight.bold,
      lineHeight: lineHeight.heading,
      letterSpacing: '-0.035em',
    },
    h2: {
      fontSize: size.sectionHeading,
      fontWeight: weight.semibold,
      lineHeight: lineHeight.heading,
      letterSpacing: '-0.02em',
    },
    h3: { fontSize: size.body, fontWeight: weight.semibold, lineHeight: lineHeight.body },
    subtitle1: {
      fontSize: size.brand,
      fontWeight: weight.bold,
      lineHeight: lineHeight.heading,
      letterSpacing: '-0.025em',
    },
    body1: { fontSize: size.body, lineHeight: lineHeight.body },
    body2: { fontSize: size.secondary, lineHeight: lineHeight.body },
    caption: { fontSize: size.caption, lineHeight: lineHeight.body },
    button: { fontSize: size.body, fontWeight: weight.semibold, textTransform: 'none' },
  },
  spacing: spacingUnit,
  shape: { borderRadius: radii.control },
  components: {
    MuiCssBaseline: {
      styleOverrides: (theme) => ({
        ':root': {
          '--cardscope-space-2': theme.spacing(2),
          '--cardscope-space-3': theme.spacing(3),
          '--cardscope-space-4': theme.spacing(4),
          '--cardscope-space-6': theme.spacing(6),
          '--cardscope-page-gutter': `clamp(${theme.spacing(5)}, 4vw, ${theme.spacing(12)})`,
          '--cardscope-section-space': `clamp(${theme.spacing(6)}, 4vw, ${theme.spacing(10)})`,
          '--cardscope-radius-control': `${radii.control}px`,
          '--cardscope-radius-panel': `${radii.panel}px`,
          '--cardscope-header-height': `${dimensions.header}px`,
          '--cardscope-workspace-width': `${dimensions.workspace}px`,
          '--cardscope-collection-header-height': `${dimensions.collectionHeader}px`,
          '--cardscope-brand-mark-size': `${dimensions.brandMark}px`,
          '--cardscope-empty-icon-size': `${dimensions.emptyStateIcon}px`,
          '--cardscope-accent-wash': alpha(colors.accent, 0.06),
          '--cardscope-search-highlight': colors.searchHighlight,
        },
      }),
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: { root: { minHeight: dimensions.control } },
    },
    MuiIconButton: {
      styleOverrides: {
        root: {
          minWidth: dimensions.control,
          minHeight: dimensions.control,
          borderRadius: radii.control,
        },
      },
    },
    MuiTypography: {
      styleOverrides: { root: { overflowWrap: 'break-word' } },
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: { rounded: { borderRadius: radii.panel } },
    },
    MuiLinearProgress: {
      styleOverrides: {
        root: { height: dimensions.progressTrack, borderRadius: radii.control },
      },
    },
    MuiAlert: {
      defaultProps: { variant: 'outlined' },
      styleOverrides: { root: { alignItems: 'center' } },
    },
    MuiTooltip: {
      defaultProps: { arrow: true },
      styleOverrides: {
        tooltip: { backgroundColor: colors.text, fontSize: size.caption },
        arrow: { color: colors.text },
      },
    },
  },
});
