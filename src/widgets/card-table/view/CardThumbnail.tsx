import StyleOutlined from '@mui/icons-material/StyleOutlined';
import { useState } from 'react';
import type { Card } from '@/entities/card';
import styles from './CardTable.module.scss';

interface CardThumbnailProps {
  readonly src: Card['thumbnailUrl'];
}

const thumbnailSize = { width: 32, height: 44 };

export const CardThumbnail: React.FC<CardThumbnailProps> = ({ src }) => {
  const [hasError, setHasError] = useState(false);

  return (
    <span className={styles.thumbnail} style={thumbnailSize} aria-hidden="true">
      {src && !hasError ? (
        <img
          className={styles.thumbnailImage}
          src={src}
          alt=""
          {...thumbnailSize}
          loading="lazy"
          onError={() => setHasError(true)}
        />
      ) : (
        <StyleOutlined fontSize="small" />
      )}
    </span>
  );
};
