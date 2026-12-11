import Button from '@mui/material/Button';
import LinearProgress from '@mui/material/LinearProgress';
import Typography from '@mui/material/Typography';
import { observer } from 'mobx-react-lite';
import type { DownloadViewModel } from '../model/DownloadViewModel';
import styles from './DownloadPanel.module.scss';

interface DownloadPanelProps {
  readonly viewModel: DownloadViewModel;
}

export const DownloadPanel: React.FC<DownloadPanelProps> = observer(({ viewModel }) => {
  const { state } = viewModel;

  return (
    <div className={styles.panel}>
      <div className={styles.row}>
        <Typography role="status" variant="body1" data-tone={state.tone} className={styles.message}>
          {state.message}
        </Typography>
        {state.action && (
          <Button className={styles.action} variant="outlined" onClick={state.action.execute}>
            {state.action.label}
          </Button>
        )}
      </div>
      {state.kind === 'progress' && (
        <div className={styles.progress}>
          <div className={styles.row}>
            <Typography variant="body2" className={styles.bytes}>
              {state.bytes}
            </Typography>
            {state.percent !== null && (
              <Typography variant="body2" className={styles.percent}>
                {state.percent}%
              </Typography>
            )}
          </div>
          {state.percent === null ? (
            <LinearProgress aria-label="Collection download progress" />
          ) : (
            <LinearProgress
              className={styles.determinate}
              aria-label="Collection download progress"
              variant="determinate"
              value={state.percent}
            />
          )}
        </div>
      )}
    </div>
  );
});
