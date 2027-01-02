import { Link } from 'react-router';
import { displayName, hasDigitalManual, type Item } from '@/domain/model';
import { t } from '@/i18n';
import { Thumb } from './Thumb';
import { AttentionBadge, PartsBadge } from './WarrantyBadge';
import { IconFile } from './icons';

/** Γραμμή προϊόντος στη λίστα: ποιο είναι και πού βρίσκεται. Ετικέτα μόνο για ό,τι ξεφεύγει (λείπει το ψηφιακό, λήγει ή έληξε η εγγύηση). */
export function ItemCard({ item, room, selected }: { item: Item; room: string; selected: boolean }) {
  const sub = [item.name && [item.brand, item.model].filter(Boolean).join(' '), room].filter(Boolean).join(' · ');
  return (
    <Link to={`/item/${item.id}`} aria-current={selected ? 'page' : undefined} draggable={false}
      className={`flex items-center gap-3.5 rounded-3xl p-3 transition active:scale-[0.99] ${selected ? 'bg-accent-soft' : 'bg-surface shadow-card'}`}>
      <Thumb item={item} className="size-16 rounded-2xl text-xl" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[16px] font-bold leading-snug">{displayName(item) || t('Χωρίς όνομα')}</p>
        {sub && <p className="truncate text-sm text-ink-2">{sub}</p>}
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 empty:hidden">
          {!hasDigitalManual(item) && <span className="badge badge-mute"><IconFile className="text-sm" />{t('Χωρίς ψηφιακό')}</span>}
          <AttentionBadge item={item} />
          <PartsBadge item={item} />
        </div>
      </div>
    </Link>
  );
}
