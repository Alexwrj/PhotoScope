import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider } from '@mui/material/styles';
import { CardExplorerPage } from '@/pages/card-explorer';
import type { createApp } from './createApp';
import { theme } from './theme';
import './styles/global.css';

interface AppProps {
  readonly app: ReturnType<typeof createApp>;
}

const App: React.FC<AppProps> = ({ app }) => {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <CardExplorerPage model={app.cardExplorer} />
    </ThemeProvider>
  );
};

export default App;
