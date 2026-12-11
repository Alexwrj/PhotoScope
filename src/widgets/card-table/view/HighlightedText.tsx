import { splitHighlightedText } from '@/entities/card';
import styles from './CardTable.module.scss';

interface HighlightedTextProps {
  readonly text: string;
  readonly query: string;
}

export const HighlightedText: React.FC<HighlightedTextProps> = ({ text, query }) =>
  splitHighlightedText(text, query).map((segment, index) =>
    segment.isMatch ? (
      <mark className={styles.match} key={index}>
        {segment.text}
      </mark>
    ) : (
      segment.text
    ),
  );
