import { StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { rupees } from '@/lib/format';
import { C, R, S } from '@/lib/theme';
import type { Ticket } from '@/lib/types';
import { T } from './ui';

/** One seat's ticket: the QR code the gate scans (drawn on the phone, so it works offline). */
export function TicketCard({ ticket, index, count, isMovie, bookingVoid, size = 200 }: {
  ticket: Ticket;
  index: number;
  count: number;
  isMovie: boolean;
  bookingVoid?: boolean;
  size?: number;
}) {
  const dead = bookingVoid || ticket.status === 'void';
  const seat = isMovie ? `Row ${ticket.row_label} · Seat ${ticket.seat_number}` : `Block ${ticket.section} · Row ${ticket.row_label} · Seat ${ticket.seat_number}`;
  const state = dead ? 'Void' : ticket.checked_in_at ? 'Used at the gate' : 'Valid';
  return (
    <View style={[styles.card, dead && { opacity: 0.5 }]} testID="ticket" accessibilityLabel={`Ticket ${index + 1} of ${count}, ${seat}, ${state}`}>
      <View style={styles.head}>
        <T style={{ color: C.white, fontWeight: '700', flex: 1 }} numberOfLines={1}>{seat}</T>
        <T variant="small" style={{ color: 'rgba(255,255,255,.7)' }}>{ticket.label}</T>
      </View>
      <View style={styles.body}>
        <View style={styles.qr} accessibilityRole="image" accessibilityLabel="QR code to show at the entrance">
          <QRCode value={ticket.code} size={size} ecl="M" backgroundColor={C.white} color={C.ink} quietZone={8} />
        </View>
        <T variant="small" style={{ marginTop: S.md }}>Ticket {index + 1} of {count} · {rupees(ticket.price_paise)}</T>
        <T variant="mono" selectable style={{ marginTop: 4, textAlign: 'center' }}>{ticket.code}</T>
        <View style={[styles.badge, { backgroundColor: dead ? '#c2362f1a' : ticket.checked_in_at ? C.brandSoft : '#1f9d551a' }]}>
          <T variant="small" style={{ fontWeight: '700', color: dead ? C.bad : ticket.checked_in_at ? C.brand : C.ok }}>{state}</T>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: R.xl, overflow: 'hidden', borderWidth: 1, borderColor: C.line },
  head: { backgroundColor: C.ink, paddingHorizontal: S.lg, paddingVertical: S.md, flexDirection: 'row', alignItems: 'center', gap: S.sm },
  body: { alignItems: 'center', padding: S.xl },
  qr: { padding: 4, backgroundColor: C.white, borderRadius: R.md },
  badge: { marginTop: S.md, borderRadius: R.pill, paddingHorizontal: S.md, paddingVertical: 4 },
});
