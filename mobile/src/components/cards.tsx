import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Link } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { dateTimeLabel, rupees } from '@/lib/format';
import { C, R, S, hsl } from '@/lib/theme';
import type { EventCard, MovieCard } from '@/lib/types';
import { T } from './ui';

/** The film's TMDB poster, or generated art (the title on a colour field) when there is none. */
export function Poster({ movie, width, large }: { movie: Pick<MovieCard, 'title' | 'poster_hue' | 'certificate' | 'tagline' | 'poster_url'>; width: number; large?: boolean }) {
  const h = movie.poster_hue;
  if (movie.poster_url) {
    return (
      <View style={[styles.poster, { width, height: width * 1.5, backgroundColor: C.ink }]} accessibilityRole="image" accessibilityLabel={`${movie.title} poster`}>
        <Image source={{ uri: movie.poster_url }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
        <View style={styles.cert}>
          <T variant="small" style={{ color: C.white, fontWeight: '800', fontSize: 11 }}>{movie.certificate}</T>
        </View>
      </View>
    );
  }
  return (
    <LinearGradient
      colors={[hsl(h, 70, 34), hsl((h + 40) % 360, 60, 12)]}
      start={{ x: 0.2, y: 0 }}
      end={{ x: 0.8, y: 1 }}
      style={[styles.poster, { width, height: width * 1.5, padding: large ? S.xl : S.md }]}
      accessibilityRole="image"
      accessibilityLabel={`${movie.title} poster`}>
      <View style={[styles.glow, { backgroundColor: hsl(h, 90, 65) }]} />
      <View style={styles.ring} />
      <View style={styles.cert}>
        <T variant="small" style={{ color: C.white, fontWeight: '800', fontSize: 11 }}>{movie.certificate}</T>
      </View>
      <T style={{ color: C.white, fontWeight: '800', fontSize: large ? 34 : 20, lineHeight: large ? 34 : 21, letterSpacing: -0.5 }} numberOfLines={4}>
        {movie.title}
      </T>
      {large && movie.tagline ? <T style={{ color: 'rgba(255,255,255,.8)', marginTop: S.sm }}>{movie.tagline}</T> : null}
    </LinearGradient>
  );
}

export function MovieTile({ movie, width }: { movie: MovieCard; width: number }) {
  return (
    <Link href={{ pathname: '/movie/[slug]', params: { slug: movie.slug } }} asChild>
      <Pressable style={{ width }} accessibilityRole="link" accessibilityLabel={`${movie.title}, ${movie.genres.join(', ')}`} testID="movie-tile">
        <Poster movie={movie} width={width} />
        <T style={{ fontWeight: '700', marginTop: S.sm }} numberOfLines={1}>{movie.title}</T>
        <T variant="small" numberOfLines={1}>
          {movie.rating_x10 != null ? `★ ${(movie.rating_x10 / 10).toFixed(1)} · ` : ''}
          {movie.genres.join(', ')}
        </T>
      </Pressable>
    </Link>
  );
}

/** A live event in a list: colour band, title, when and where, price from. */
export function EventRow({ event }: { event: EventCard }) {
  const h = event.hero_hue;
  return (
    <Link href={{ pathname: '/event/[id]', params: { id: event.id } }} asChild>
      <Pressable style={({ pressed }) => [styles.row, pressed && { opacity: 0.9 }]} accessibilityRole="link" testID="event-row">
        <LinearGradient colors={[C.ink, hsl(h, 55, 26)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.band}>
          <T variant="eyebrow" style={{ color: 'rgba(255,255,255,.75)' }}>{event.competition ?? event.category}</T>
          <T style={{ color: C.white, fontWeight: '800', fontSize: 19, marginTop: 4 }} numberOfLines={2}>{event.title}</T>
        </LinearGradient>
        <View style={{ padding: S.md, gap: 2 }}>
          <T style={{ fontWeight: '600' }}>{dateTimeLabel(event.starts_at)}</T>
          <T variant="small" numberOfLines={1}>{event.venue_name}, {event.city}</T>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
            <T variant="small" style={{ color: event.status === 'sold_out' ? C.bad : C.ink, fontWeight: '600' }}>
              {event.status === 'sold_out' ? 'Sold out' : event.min_price != null ? `From ${rupees(event.min_price)}` : ''}
            </T>
            <T variant="small" style={{ color: C.brand, fontWeight: '700' }}>See seats in 3D ›</T>
          </View>
        </View>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  poster: { borderRadius: R.lg, overflow: 'hidden', justifyContent: 'flex-end' },
  glow: { position: 'absolute', right: -40, top: -40, width: 160, height: 160, borderRadius: 80, opacity: 0.35 },
  ring: { position: 'absolute', right: -30, top: 30, width: 120, height: 120, borderRadius: 60, borderWidth: 1, borderColor: 'rgba(255,255,255,.2)' },
  cert: { position: 'absolute', left: 10, top: 10, backgroundColor: 'rgba(0,0,0,.4)', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },
  row: { backgroundColor: C.card, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  band: { padding: S.lg, minHeight: 92, justifyContent: 'flex-end' },
});
