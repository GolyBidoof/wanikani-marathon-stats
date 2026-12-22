import marathonThreadUrls from '../../data/marathon-threads.json';

const MARATHON_THREAD_URLS = marathonThreadUrls as Record<string, string>;

export function getMarathonThreadUrl(marathonName: string): string | null {
  return MARATHON_THREAD_URLS[marathonName] ?? null;
}
