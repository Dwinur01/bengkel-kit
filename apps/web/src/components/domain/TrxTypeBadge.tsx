import type { TrxType } from '@bengkelkit/shared';
import { TRX_TYPE_LABEL } from '../../lib/trx';
import { Badge, type BadgeTone } from '../ui';

const TONE: Record<TrxType, BadgeTone> = {
  OPENING: 'neutral',
  IN: 'success',
  OUT: 'warning',
  LOAN: 'info',
  RETURN: 'info',
  MOVE: 'neutral',
  ADJUST: 'danger',
};

export function TrxTypeBadge({ type }: { type: TrxType }) {
  return <Badge tone={TONE[type]}>{TRX_TYPE_LABEL[type]}</Badge>;
}
