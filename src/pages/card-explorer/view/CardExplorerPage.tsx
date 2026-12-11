import Inventory2Outlined from '@mui/icons-material/Inventory2Outlined';
import NorthEastRounded from '@mui/icons-material/NorthEastRounded';
import StyleOutlined from '@mui/icons-material/StyleOutlined';
import Link from '@mui/material/Link';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import styles from './CardExplorerPage.module.css';

export function CardExplorerPage() {
  return (
    <>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <div className={styles.brand}>
            <span className={styles.brandMark}>
              <StyleOutlined fontSize="inherit" aria-hidden="true" />
            </span>
            <Typography component="span" variant="subtitle1">
              CardScope
            </Typography>
          </div>
          <Link
            href="https://tcgdex.dev/"
            target="_blank"
            rel="noopener noreferrer"
            variant="body2"
            color="textSecondary"
            underline="hover"
            className={styles.sourceLink}
          >
            Data by TCGdex <NorthEastRounded fontSize="inherit" aria-hidden="true" />
          </Link>
        </div>
      </header>

      <main className={styles.main}>
        <div className={styles.intro}>
          <Typography variant="h1">Card explorer</Typography>
          <Typography color="textSecondary">
            Explore and discover collectible Pokémon cards.
          </Typography>
        </div>

        <Paper
          component="section"
          variant="outlined"
          aria-labelledby="collection-heading"
          className={styles.collection}
        >
          <div className={styles.collectionHeader}>
            <Typography id="collection-heading" variant="h2">
              Collection
            </Typography>
          </div>
          <div className={styles.emptyState}>
            <span className={styles.emptyIcon}>
              <Inventory2Outlined fontSize="inherit" aria-hidden="true" />
            </span>
            <Typography variant="h3">No cards loaded</Typography>
          </div>
        </Paper>
      </main>
    </>
  );
}
