import { 
  LinkItem, 
  Folder, 
  PersonalSource,
  LearnedPreferences, 
  RecommendationCandidate, 
  ReadingMode,
  TimeOfDayBucket 
} from '../types';
import { CURATED_FOCUS_SUGGESTIONS } from '../data/curatedCatalog';
import { LIGHT_BUSINESS, LONG_BUSINESS, type ReadingSource } from '../data/readingSources';
import { LIGHT_CULTURE } from '../data/lightCulture';
import { LIGHT_MARKETS } from '../data/lightBusiness';
import { LIGHT_DISCOVERIES } from '../data/lightDiscoveries';
import { LIGHT_IDEAS } from '../data/lightIdeas';
import { LONG_READS } from '../data/longReads';
import { LONG_IDEAS } from '../data/longIdeas';
import { LONG_SOCIETY } from '../data/longSociety';
import { LONG_INDUSTRY } from '../data/longIndustry';
import { getTimeOfDayBucket } from './timeBudget';
import { normalizePersonalSources } from './personalSources';
import { sourcePublisher, sourceUrlKey } from './sourceFeedback';

import { SUGGESTION_HISTORY_LIMIT, SUGGESTION_HISTORY_AGE_MS } from './suggestionHistory';
export { SUGGESTION_HISTORY_LIMIT };

/** Keep display history separate from preference feedback: seeing an item is not a rejection. */
export function recordSuggestionShown(
  prefs: LearnedPreferences,
  id: string,
  now = Date.now()
): LearnedPreferences {
  return {
    ...prefs,
    recentShown: [
      { id, timestamp: now },
      ...(prefs.recentShown || []).filter(item => item.id !== id && item.timestamp > now - SUGGESTION_HISTORY_AGE_MS),
    ].slice(0, SUGGESTION_HISTORY_LIMIT),
  };
}

export function generateCandidatePool(
  _links?: LinkItem[],
  _folders?: Folder[],
  personalSources: PersonalSource[] = []
): RecommendationCandidate[] {
  return [
    ...CURATED_FOCUS_SUGGESTIONS.map((quest) => ({ ...quest })),
    ...normalizePersonalSources(personalSources).map((source): RecommendationCandidate => ({
      ...source, id: `personal:${source.id}`, kind: 'web', sourceType: 'personal',
      rationale: 'From your personal sources.',
    })),
  ];
}

function readingSource([slug, title, url, category, description, durationEstimateMinutes]: ReadingSource,
  readingMode: ReadingMode): RecommendationCandidate {
  return {
    id: `source:${readingMode}:${slug}`, title, url, category, description, durationEstimateMinutes,
    readingMode, tags: [category], kind: 'web', sourceType: 'curated_web', recurrence: 'ongoing',
    rationale: description,
  };
}

export function buildReadingLibraries(personalSources: PersonalSource[] = []) {
  const libraries = {
    light: [...LIGHT_BUSINESS, ...LIGHT_CULTURE, ...LIGHT_MARKETS, ...LIGHT_DISCOVERIES, ...LIGHT_IDEAS]
      .map(item => readingSource(item, 'light')),
    long: [...LONG_BUSINESS, ...LONG_READS, ...LONG_IDEAS, ...LONG_SOCIETY, ...LONG_INDUSTRY]
      .map(item => readingSource(item, 'long')),
  };
  const urls = new Set([...libraries.light, ...libraries.long].map(item => sourceUrlKey(item.url!)));
  for (const source of normalizePersonalSources(personalSources)) {
    const key = sourceUrlKey(source.url);
    if (urls.has(key)) continue;
    urls.add(key);
    const readingMode = source.durationEstimateMinutes <= 5 ? 'light' : 'long';
    libraries[readingMode].push({
      ...source, id: `personal:${source.id}`, category: source.category || 'My sources',
      readingMode, kind: 'web', sourceType: 'personal', recurrence: 'ongoing', rationale: 'From your sources.',
    });
  }
  return libraries;
}

export function rankReadingSources(sources: RecommendationCandidate[], prefs: LearnedPreferences, time: TimeOfDayBucket,
  historySources: RecommendationCandidate[] = sources) {
  const now = Date.now();
  const byId = new Map(historySources.map(idea => [idea.id, idea]));
  const recent = (prefs.recentShown ?? [])
    .filter(entry => entry.timestamp > now - SUGGESTION_HISTORY_AGE_MS && byId.has(entry.id))
    .sort((a, b) => b.timestamp - a.timestamp)
    .map(entry => byId.get(entry.id)!);
  // After a full rotation, let preferences reorder the least recently shown third.
  const cooldown = new Map(recent.filter(idea => sources.some(source => source.id === idea.id)).map((idea, index) => [
    idea.id, 1 + Math.max(0, Math.ceil(sources.length * 2 / 3) - index),
  ]));
  const rejected = new Set(prefs.recentRejections
    .filter(entry => entry.timestamp > now - 7200000).map(entry => entry.id));

  const last = recent[0];
  const diversityPenalty = (idea: RecommendationCandidate) => Number(Boolean(last?.category && last.category === idea.category))
    + Number(Boolean(sourcePublisher(last ?? {}) && sourcePublisher(last ?? {}) === sourcePublisher(idea)));
  return sources.map(idea => {
    const affinity = Math.tanh((scoreCandidate(idea, prefs, time) - 6) / 8);
    const sameSubject = recent[0]?.category === idea.category;
    const ease = idea.readingMode === 'light' ? (4 - idea.durationEstimateMinutes) * 0.15 : 0;
    const score = affinity + ease + Math.random() - (sameSubject ? 1.5 : 0);
    return { ...idea, score };
  }).sort((a, b) =>
    Number(rejected.has(a.id)) - Number(rejected.has(b.id)) ||
    (cooldown.get(a.id) ?? 0) - (cooldown.get(b.id) ?? 0) ||
    diversityPenalty(a) - diversityPenalty(b) ||
    b.score - a.score
  );
}

export function scoreCandidate(
  candidate: RecommendationCandidate,
  prefs: LearnedPreferences,
  timeOfDay: TimeOfDayBucket
): number {
  let score = 5.0; // baseline score

  const categoryKey = candidate.category || candidate.folderName || candidate.folderId;

  // 1. Category weight
  if (categoryKey && prefs.categoryWeights[categoryKey]) {
    score += prefs.categoryWeights[categoryKey] * 2.0;
  }

  // 2. Tag weights
  if (candidate.tags && candidate.tags.length > 0) {
    candidate.tags.forEach((tag) => {
      if (prefs.tagWeights[tag]) {
        score += prefs.tagWeights[tag] * 1.5;
      }
    });
  }

  // 3. Time-of-day affinity
  const timeAffinityMap = prefs.timeOfDayAffinity[timeOfDay] || {};
  if (categoryKey && timeAffinityMap[categoryKey]) {
    score += timeAffinityMap[categoryKey] * 2.5;
  }

  // 4. Source type bias
  if (candidate.sourceType === 'personal') {
    score += 1.8;
  } else if (candidate.sourceType === 'curated_web') {
    score += 1.6;
  } else if (candidate.sourceType === 'habit_idea') {
    score += 1.4;
  } else if (candidate.sourceType === 'reading_list') {
    score += 1.8;
  } else if (candidate.sourceType === 'micro_quest') {
    score += 1.2;
  }

  // 5. Recent rejection penalty (suppress for 2 hours)
  const twoHoursAgo = Date.now() - 7200000;
  const wasRecentlyRejected = prefs.recentRejections.some(
    (r) => r.id === candidate.id && r.timestamp > twoHoursAgo
  );
  if (wasRecentlyRejected) {
    score -= 40.0; // severe temporary penalty
  }

  // 6. Multi-Armed Bandit Epsilon exploration noise (random factor)
  const explorationNoise = (Math.random() - 0.5) * 2.0;
  score += explorationNoise;

  return score;
}

export function getRankedRecommendations(
  candidates: RecommendationCandidate[],
  prefs: LearnedPreferences,
  timeOfDay: TimeOfDayBucket = getTimeOfDayBucket(),
  limit: number = 1,
  completedSuggestions: Record<string, number> = {},
): RecommendationCandidate[] {
  if (candidates.length === 0) return [];

  const scored = candidates.filter(cand => cand.recurrence !== 'one-time' || !completedSuggestions[cand.id]).map((cand) => {
    const calculatedScore = scoreCandidate(cand, prefs, timeOfDay);
    
    // Generate dynamic rationale
    let dynamicRationale = cand.rationale;
    if (timeOfDay === 'evening' && (cand.sourceType === 'reading_list' || cand.tags.includes('Reading'))) {
      dynamicRationale = '🌙 High evening reading affinity — perfect for unwinding productively.';
    } else if (timeOfDay === 'morning' && cand.tags.includes('Coding')) {
      dynamicRationale = '☀️ Morning mental sharpness recommendation.';
    } else if (cand.tags.some(t => prefs.tagWeights[t] && prefs.tagWeights[t] > 2)) {
      const topTag = cand.tags.find(t => prefs.tagWeights[t] > 2);
      dynamicRationale = `⭐ Recommended because you frequently explore #${topTag}.`;
    }

    return {
      ...cand,
      score: calculatedScore,
      rationale: dynamicRationale,
    };
  });

  // Exhaust unseen choices before recycling recent ones, even with strong learned preferences.
  // If a small filtered pool is exhausted, recycle the least recently shown item first.
  const now = Date.now();
  const shownAt = new Map((prefs.recentShown || [])
    .filter(item => item.timestamp > now - SUGGESTION_HISTORY_AGE_MS)
    .map(item => [item.id, item.timestamp]));
  const rejected = new Set(prefs.recentRejections
    .filter(item => item.timestamp > now - 7200000).map(item => item.id));
  scored.sort((a, b) => {
    const rejectionOrder = Number(rejected.has(a.id)) - Number(rejected.has(b.id));
    if (rejectionOrder) return rejectionOrder;
    const aShown = shownAt.get(a.id) || 0;
    const bShown = shownAt.get(b.id) || 0;
    return aShown - bShown || (b.score ?? 0) - (a.score ?? 0);
  });

  return scored.slice(0, limit);
}

export function recordApproval(
  prevPrefs: LearnedPreferences,
  candidate: RecommendationCandidate,
  timeOfDay: TimeOfDayBucket
): LearnedPreferences {
  const newCategoryWeights = { ...prevPrefs.categoryWeights };
  const newTagWeights = { ...prevPrefs.tagWeights };
  const newTimeAffinity = { ...prevPrefs.timeOfDayAffinity, [timeOfDay]: { ...prevPrefs.timeOfDayAffinity[timeOfDay] } };

  const categoryKey = candidate.category || candidate.folderName || candidate.folderId;

  // Boost category (+1.0)
  if (categoryKey) {
    newCategoryWeights[categoryKey] = (newCategoryWeights[categoryKey] || 0) + 1.0;
  }

  // Boost tags (+0.6)
  candidate.tags.forEach((tag) => {
    newTagWeights[tag] = Math.min(10, (newTagWeights[tag] || 0) + 0.6);
  });

  // Boost time-of-day affinity (+1.2)
  if (categoryKey) {
    if (!newTimeAffinity[timeOfDay]) newTimeAffinity[timeOfDay] = {};
    newTimeAffinity[timeOfDay][categoryKey] = (newTimeAffinity[timeOfDay][categoryKey] || 0) + 1.2;
  }

  return {
    ...prevPrefs,
    categoryWeights: newCategoryWeights,
    tagWeights: newTagWeights,
    timeOfDayAffinity: newTimeAffinity,
    approvalsCount: prevPrefs.approvalsCount + 1,
  };
}

export function recordRejection(
  prevPrefs: LearnedPreferences,
  candidate: RecommendationCandidate,
  timeOfDay: TimeOfDayBucket
): LearnedPreferences {
  const newCategoryWeights = { ...prevPrefs.categoryWeights };
  const newTagWeights = { ...prevPrefs.tagWeights };
  const newTimeAffinity = { ...prevPrefs.timeOfDayAffinity, [timeOfDay]: { ...prevPrefs.timeOfDayAffinity[timeOfDay] } };

  const categoryKey = candidate.category || candidate.folderName || candidate.folderId;

  // Slight penalty on category (-0.4)
  if (categoryKey) {
    newCategoryWeights[categoryKey] = Math.max(-5, (newCategoryWeights[categoryKey] || 0) - 0.4);
  }

  // Slight penalty on tags (-0.3)
  candidate.tags.forEach((tag) => {
    newTagWeights[tag] = Math.max(-5, (newTagWeights[tag] || 0) - 0.3);
  });

  // Suppress time of day category (-0.5)
  if (categoryKey) {
    if (!newTimeAffinity[timeOfDay]) newTimeAffinity[timeOfDay] = {};
    newTimeAffinity[timeOfDay][categoryKey] = (newTimeAffinity[timeOfDay][categoryKey] || 0) - 0.5;
  }

  // Add to recent rejections (keep latest 30)
  const recentRejections = [
    { id: candidate.id, timestamp: Date.now() },
    ...prevPrefs.recentRejections.slice(0, 29),
  ];

  return {
    ...prevPrefs,
    categoryWeights: newCategoryWeights,
    tagWeights: newTagWeights,
    timeOfDayAffinity: newTimeAffinity,
    rejectionsCount: prevPrefs.rejectionsCount + 1,
    recentRejections,
  };
}

// Optional OpenRouter API Web Discovery fallback
export async function fetchOpenRouterIdea(
  apiKey: string,
  model: string = 'google/gemini-2.0-flash-001',
  userGoal: string = 'Deep work'
): Promise<RecommendationCandidate | null> {
  if (!apiKey || !apiKey.trim()) return null;

  try {
    const prompt = `Suggest 1 high-quality, highly engaging, and productive web article, tutorial, or educational resource for a curious student/developer whose goal is "${userGoal}".
Return ONLY a valid JSON object with:
{
  "title": "Clear actionable title",
  "url": "https://...",
  "description": "Short 1-2 sentence compelling summary",
  "tags": ["Tag1", "Tag2"],
  "durationEstimateMinutes": 15,
  "rationale": "Why this is high-signal"
}`;

    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey.trim()}`,
        'HTTP-Referer': window.location.origin || 'http://localhost:5173',
        'X-Title': 'LaunchPad Focus Dashboard',
      },
      body: JSON.stringify({
        model: model || 'google/gemini-2.0-flash-001',
        messages: [{ role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
        max_tokens: 300,
        temperature: 0.7,
      }),
    });

    if (!response.ok) {
      console.warn('OpenRouter API request failed with status:', response.status);
      return null;
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;
    if (!content) return null;

    const parsed = JSON.parse(content);
    return {
      id: `openrouter-${Date.now()}`,
      title: parsed.title || 'Curated Productive Web Deep-Dive',
      url: parsed.url || 'https://news.ycombinator.com',
      description: parsed.description || 'AI-discovered high-signal article.',
      folderName: 'AI Web Discovery',
      tags: Array.isArray(parsed.tags) ? parsed.tags : ['Learning', 'Web'],
      durationEstimateMinutes: parsed.durationEstimateMinutes || 15,
      sourceType: 'ai_web',
      rationale: `✨ AI Curated Idea: ${parsed.rationale || 'Matched to your focus goal'}`,
    };
  } catch (err) {
    console.error('Failed to fetch from OpenRouter:', err);
    return null;
  }
}
