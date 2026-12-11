import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider } from '@mui/material/styles';
import { CardExplorerPage } from '@/pages/card-explorer';
import { theme } from './theme';
import './styles/global.css';

function App() {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <CardExplorerPage />
    </ThemeProvider>
  );
}

export default App;
