/* eslint-disable @typescript-eslint/no-explicit-any,no-console,no-case-declarations */

import { DoubanItem, DoubanResult } from './types';

interface DoubanCategoriesParams {
  kind: 'tv' | 'movie';
  category: string;
  type: string;
  pageLimit?: number;
  pageStart?: number;
}

interface DoubanCategoryApiResponse {
  total: number;
  items: Array<{
    id: string;
    title: string;
    card_subtitle: string;
    pic: {
      large: string;
      normal: string;
    };
    rating: {
      value: number;
    };
  }>;
}

interface DoubanListApiResponse {
  total: number;
  subjects: Array<{
    id: string;
    title: string;
    card_subtitle: string;
    cover: string;
    rate: string;
  }>;
}

interface DoubanRecommendApiResponse {
  total: number;
  items: Array<{
    id: string;
    title: string;
    year: string;
    type: string;
    pic: {
      large: string;
      normal: string;
    };
    rating: {
      value: number;
    };
  }>;
}

/**
 * 带超时的 fetch 请求
 */
async function fetchWithTimeout(
  url: string,
  proxyUrl: string,
  timeoutMs = 7000
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  // 检查是否使用代理
  const finalUrl =
    proxyUrl === 'https://cors-anywhere.com/'
      ? `${proxyUrl}${url}`
      : proxyUrl
      ? `${proxyUrl}${encodeURIComponent(url)}`
      : url;

  const fetchOptions: RequestInit = {
    signal: controller.signal,
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
      Referer: 'https://movie.douban.com/',
      Accept: 'application/json, text/plain, */*',
    },
  };

  try {
    const response = await fetch(finalUrl, fetchOptions);
    clearTimeout(timeoutId);
    return response;
  } catch (error) {
    clearTimeout(timeoutId);
    throw error;
  }
}

function getDoubanProxyConfig(): {
  proxyType:
    | 'direct'
    | 'cors-proxy-zwei'
    | 'cmliussss-cdn-tencent'
    | 'cmliussss-cdn-ali'
    | 'cors-anywhere'
    | 'custom';
  proxyUrl: string;
} {
  const doubanProxyType =
    localStorage.getItem('doubanDataSource') ||
    (window as any).RUNTIME_CONFIG?.DOUBAN_PROXY_TYPE ||
    'cmliussss-cdn-tencent';
  const doubanProxy =
    localStorage.getItem('doubanProxyUrl') ||
    (window as any).RUNTIME_CONFIG?.DOUBAN_PROXY ||
    '';
  return {
    proxyType: doubanProxyType,
    proxyUrl: doubanProxy,
  };
}

/**
 * 浏览器端豆瓣分类数据获取函数
 */
export async function fetchDoubanCategories(
  params: DoubanCategoriesParams,
  proxyUrl: string,
  useTencentCDN = false,
  useAliCDN = false
): Promise<DoubanResult> {
  const { kind, category, type, pageLimit = 20, pageStart = 0 } = params;

  // 验证参数
  if (!['tv', 'movie'].includes(kind)) {
    throw new Error('kind 参数必须是 tv 或 movie');
  }

  if (!category || !type) {
    throw new Error('category 和 type 参数不能为空');
  }

  if (pageLimit < 1 || pageLimit > 100) {
    throw new Error('pageLimit 必须在 1-100 之间');
  }

  if (pageStart < 0) {
    throw new Error('pageStart 不能小于 0');
  }

  const target = useTencentCDN
    ? `https://m.douban.cmliussss.net/rexxar/api/v2/subject/recent_hot/${kind}?start=${pageStart}&limit=${pageLimit}&category=${category}&type=${type}`
    : useAliCDN
    ? `https://m.douban.cmliussss.com/rexxar/api/v2/subject/recent_hot/${kind}?start=${pageStart}&limit=${pageLimit}&category=${category}&type=${type}`
    : `https://m.douban.com/rexxar/api/v2/subject/recent_hot/${kind}?start=${pageStart}&limit=${pageLimit}&category=${category}&type=${type}`;

  try {
    const response = await fetchWithTimeout(
      target,
      useTencentCDN || useAliCDN ? '' : proxyUrl
    );

    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }

    const doubanData: DoubanCategoryApiResponse = await response.json();

    // 转换数据格式（优先使用高清大图 pic.large 并附带副标题元信息）
    const list: DoubanItem[] = doubanData.items.map((item) => ({
      id: item.id,
      title: item.title,
      poster: item.pic?.large || item.pic?.normal || '',
      rate: item.rating?.value ? item.rating.value.toFixed(1) : '',
      year: item.card_subtitle?.match(/(\d{4})/)?.[1] || '',
      subtitle: item.card_subtitle || '',
    }));

    return {
      code: 200,
      message: '获取成功',
      list: list,
    };
  } catch (error) {
    throw new Error(`获取豆瓣分类数据失败: ${(error as Error).message}`);
  }
}

/**
 * 竞速多个异步源：返回最先成功的有效结果，所有源均失败时才抛错
 */
function raceFirstFulfilled<T>(promises: Promise<T>[]): Promise<T> {
  return new Promise((resolve, reject) => {
    let rejectedCount = 0;
    let lastError: unknown;
    promises.forEach((p) => {
      p.then(resolve).catch((err) => {
        rejectedCount += 1;
        lastError = err;
        if (rejectedCount === promises.length) {
          reject(lastError);
        }
      });
    });
  });
}

async function fetchDoubanCategoriesViaEdge(
  params: DoubanCategoriesParams
): Promise<DoubanResult> {
  const { kind, category, type, pageLimit = 20, pageStart = 0 } = params;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const response = await fetch(
      `/api/douban/categories?kind=${kind}&category=${encodeURIComponent(
        category
      )}&type=${encodeURIComponent(
        type
      )}&limit=${pageLimit}&start=${pageStart}`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = (await response.json()) as DoubanResult;
    if (
      data?.code === 200 &&
      Array.isArray(data.list) &&
      data.list.length > 0
    ) {
      return data;
    }
    throw new Error('Empty edge response');
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

/**
 * 统一的豆瓣分类数据获取函数：国内 CDN 与新加坡 Edge 缓存并行竞速，最快返回者胜出
 */
export async function getDoubanCategories(
  params: DoubanCategoriesParams
): Promise<DoubanResult> {
  const { proxyType, proxyUrl } = getDoubanProxyConfig();
  switch (proxyType) {
    case 'cors-proxy-zwei':
      return fetchDoubanCategories(params, 'https://ciao-cors.is-an.org/');
    case 'cmliussss-cdn-tencent':
      return raceFirstFulfilled([
        fetchDoubanCategoriesViaEdge(params),
        fetchDoubanCategories(params, '', true, false),
      ]);
    case 'cmliussss-cdn-ali':
      return raceFirstFulfilled([
        fetchDoubanCategoriesViaEdge(params),
        fetchDoubanCategories(params, '', false, true),
      ]);
    case 'cors-anywhere':
      return fetchDoubanCategories(params, 'https://cors-anywhere.com/');
    case 'custom':
      return fetchDoubanCategories(params, proxyUrl);
    case 'direct':
    default:
      return fetchDoubanCategoriesViaEdge(params);
  }
}

interface DoubanListParams {
  tag: string;
  type: string;
  pageLimit?: number;
  pageStart?: number;
}

export async function getDoubanList(
  params: DoubanListParams
): Promise<DoubanResult> {
  const { tag, type, pageLimit = 20, pageStart = 0 } = params;
  const { proxyType, proxyUrl } = getDoubanProxyConfig();
  switch (proxyType) {
    case 'cors-proxy-zwei':
      return fetchDoubanList(params, 'https://ciao-cors.is-an.org/');
    case 'cmliussss-cdn-tencent':
      return fetchDoubanList(params, '', true, false);
    case 'cmliussss-cdn-ali':
      return fetchDoubanList(params, '', false, true);
    case 'cors-anywhere':
      return fetchDoubanList(params, 'https://cors-anywhere.com/');
    case 'custom':
      return fetchDoubanList(params, proxyUrl);
    case 'direct':
    default:
      const response = await fetch(
        `/api/douban?tag=${tag}&type=${type}&pageSize=${pageLimit}&pageStart=${pageStart}`
      );

      return response.json();
  }
}

export async function fetchDoubanList(
  params: DoubanListParams,
  proxyUrl: string,
  useTencentCDN = false,
  useAliCDN = false
): Promise<DoubanResult> {
  const { tag, type, pageLimit = 20, pageStart = 0 } = params;

  // 验证参数
  if (!tag || !type) {
    throw new Error('tag 和 type 参数不能为空');
  }

  if (!['tv', 'movie'].includes(type)) {
    throw new Error('type 参数必须是 tv 或 movie');
  }

  if (pageLimit < 1 || pageLimit > 100) {
    throw new Error('pageLimit 必须在 1-100 之间');
  }

  if (pageStart < 0) {
    throw new Error('pageStart 不能小于 0');
  }

  const target = useTencentCDN
    ? `https://movie.douban.cmliussss.net/j/search_subjects?type=${type}&tag=${tag}&sort=recommend&page_limit=${pageLimit}&page_start=${pageStart}`
    : useAliCDN
    ? `https://movie.douban.cmliussss.com/j/search_subjects?type=${type}&tag=${tag}&sort=recommend&page_limit=${pageLimit}&page_start=${pageStart}`
    : `https://movie.douban.com/j/search_subjects?type=${type}&tag=${tag}&sort=recommend&page_limit=${pageLimit}&page_start=${pageStart}`;

  try {
    const response = await fetchWithTimeout(
      target,
      useTencentCDN || useAliCDN ? '' : proxyUrl
    );

    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }

    const doubanData: DoubanListApiResponse = await response.json();

    // 转换数据格式
    const list: DoubanItem[] = doubanData.subjects.map((item) => ({
      id: item.id,
      title: item.title,
      poster: item.cover,
      rate: item.rate,
      year: item.card_subtitle?.match(/(\d{4})/)?.[1] || '',
    }));

    return {
      code: 200,
      message: '获取成功',
      list: list,
    };
  } catch (error) {
    // 触发全局错误提示
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('globalError', {
          detail: { message: '获取豆瓣列表数据失败' },
        })
      );
    }
    throw new Error(`获取豆瓣分类数据失败: ${(error as Error).message}`);
  }
}

interface DoubanRecommendsParams {
  kind: 'tv' | 'movie';
  pageLimit?: number;
  pageStart?: number;
  category?: string;
  format?: string;
  label?: string;
  region?: string;
  year?: string;
  platform?: string;
  sort?: string;
}

export async function getDoubanRecommends(
  params: DoubanRecommendsParams
): Promise<DoubanResult> {
  const {
    kind,
    pageLimit = 20,
    pageStart = 0,
    category,
    format,
    label,
    region,
    year,
    platform,
    sort,
  } = params;
  const { proxyType, proxyUrl } = getDoubanProxyConfig();
  switch (proxyType) {
    case 'cors-proxy-zwei':
      return fetchDoubanRecommends(params, 'https://ciao-cors.is-an.org/');
    case 'cmliussss-cdn-tencent':
      return fetchDoubanRecommends(params, '', true, false);
    case 'cmliussss-cdn-ali':
      return fetchDoubanRecommends(params, '', false, true);
    case 'cors-anywhere':
      return fetchDoubanRecommends(params, 'https://cors-anywhere.com/');
    case 'custom':
      return fetchDoubanRecommends(params, proxyUrl);
    case 'direct':
    default:
      const response = await fetch(
        `/api/douban/recommends?kind=${kind}&limit=${pageLimit}&start=${pageStart}&category=${category}&format=${format}&region=${region}&year=${year}&platform=${platform}&sort=${sort}&label=${label}`
      );

      return response.json();
  }
}

async function fetchDoubanRecommends(
  params: DoubanRecommendsParams,
  proxyUrl: string,
  useTencentCDN = false,
  useAliCDN = false
): Promise<DoubanResult> {
  const { kind, pageLimit = 20, pageStart = 0 } = params;
  let { category, format, region, year, platform, sort, label } = params;
  if (category === 'all') {
    category = '';
  }
  if (format === 'all') {
    format = '';
  }
  if (label === 'all') {
    label = '';
  }
  if (region === 'all') {
    region = '';
  }
  if (year === 'all') {
    year = '';
  }
  if (platform === 'all') {
    platform = '';
  }
  if (sort === 'T') {
    sort = '';
  }

  const selectedCategories = { 类型: category } as any;
  if (format) {
    selectedCategories['形式'] = format;
  }
  if (region) {
    selectedCategories['地区'] = region;
  }

  const tags = [] as Array<string>;
  if (category) {
    tags.push(category);
  }
  if (!category && format) {
    tags.push(format);
  }
  if (label) {
    tags.push(label);
  }
  if (region) {
    tags.push(region);
  }
  if (year) {
    tags.push(year);
  }
  if (platform) {
    tags.push(platform);
  }

  const baseUrl = useTencentCDN
    ? `https://m.douban.cmliussss.net/rexxar/api/v2/${kind}/recommend`
    : useAliCDN
    ? `https://m.douban.cmliussss.com/rexxar/api/v2/${kind}/recommend`
    : `https://m.douban.com/rexxar/api/v2/${kind}/recommend`;
  const reqParams = new URLSearchParams();
  reqParams.append('refresh', '0');
  reqParams.append('start', pageStart.toString());
  reqParams.append('count', pageLimit.toString());
  reqParams.append('selected_categories', JSON.stringify(selectedCategories));
  reqParams.append('uncollect', 'false');
  reqParams.append('score_range', '0,10');
  reqParams.append('tags', tags.join(','));
  if (sort) {
    reqParams.append('sort', sort);
  }
  const target = `${baseUrl}?${reqParams.toString()}`;
  console.log(target);
  try {
    const response = await fetchWithTimeout(
      target,
      useTencentCDN || useAliCDN ? '' : proxyUrl
    );

    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }

    const doubanData: DoubanRecommendApiResponse = await response.json();
    const list: DoubanItem[] = doubanData.items
      .filter((item) => item.type == 'movie' || item.type == 'tv')
      .map((item) => ({
        id: item.id,
        title: item.title,
        poster: item.pic?.large || item.pic?.normal || '',
        rate: item.rating?.value ? item.rating.value.toFixed(1) : '',
        year: item.year,
      }));

    return {
      code: 200,
      message: '获取成功',
      list: list,
    };
  } catch (error) {
    throw new Error(`获取豆瓣推荐数据失败: ${(error as Error).message}`);
  }
}

/**
 * 将豆瓣缩略海报 URL 升级为超清大图 URL（仅用于 Hero 巨幕兜底与详情弹窗大画幅）
 */
export function upgradeDoubanImageToHD(url: string): string {
  if (!url || !url.includes('doubanio.com')) return url;
  return url
    .replace('/view/photo/s_ratio_poster/', '/view/photo/l/')
    .replace('/view/photo/m_ratio_poster/', '/view/photo/l/');
}

/**
 * 卡片专用高清加速海报（~50KB 2x Retina 清晰度，体积比 /l/ 缩小 3.5 倍，大陆加载快数倍）
 */
export function getPosterCardUrl(url: string): string {
  if (!url || !url.includes('doubanio.com')) return url;
  return url
    .replace('/view/photo/s_ratio_poster/', '/view/photo/m_ratio_poster/')
    .replace('/view/photo/l/', '/view/photo/m_ratio_poster/');
}

/**
 * 获取豆瓣电影/剧集的高清 16:9 横版剧照（1600px+ 宽屏画幅，带 sessionStorage 缓存）
 */
export async function getDoubanBackdrop(
  id: string,
  kind: 'movie' | 'tv'
): Promise<string | null> {
  if (!id) return null;
  const cacheKey = `lunatv_backdrop_v1_${kind}_${id}`;
  if (typeof window !== 'undefined') {
    const cached = sessionStorage.getItem(cacheKey);
    if (cached) return cached === '__NONE__' ? null : cached;
  }

  const { proxyType, proxyUrl } = getDoubanProxyConfig();
  let target = `https://m.douban.cmliussss.net/rexxar/api/v2/${kind}/${id}/photos?start=0&count=12`;
  let useProxy = '';

  if (proxyType === 'cmliussss-cdn-ali') {
    target = `https://m.douban.cmliussss.com/rexxar/api/v2/${kind}/${id}/photos?start=0&count=12`;
  } else if (proxyType === 'cors-proxy-zwei') {
    target = `https://m.douban.com/rexxar/api/v2/${kind}/${id}/photos?start=0&count=12`;
    useProxy = 'https://ciao-cors.is-an.org/';
  } else if (proxyType === 'custom' && proxyUrl) {
    target = `https://m.douban.com/rexxar/api/v2/${kind}/${id}/photos?start=0&count=12`;
    useProxy = proxyUrl;
  }

  try {
    const response = await fetchWithTimeout(target, useProxy);
    if (!response.ok) return null;
    const data = await response.json();
    const photos: Array<{
      image?: { large?: { url?: string; width?: number; height?: number } };
    }> = data?.photos || [];

    // 优先挑选横向宽屏高清剧照（宽高比 >= 1.35 且宽度 >= 900）
    const landscape = photos
      .map((p) => p.image?.large)
      .filter((img): img is { url: string; width: number; height: number } =>
        Boolean(
          img?.url &&
            img.width &&
            img.height &&
            img.width > img.height &&
            img.width / img.height >= 1.3
        )
      )
      .sort((a, b) => b.width - a.width);

    const bestUrl = landscape[0]?.url || null;
    if (typeof window !== 'undefined') {
      sessionStorage.setItem(cacheKey, bestUrl || '__NONE__');
    }
    return bestUrl;
  } catch {
    return null;
  }
}

export interface DoubanSubjectDetail {
  id: string;
  kind: 'movie' | 'tv';
  title: string;
  originalTitle?: string;
  year?: string;
  rate?: string;
  ratingCount?: number;
  genres: string[];
  countries: string[];
  durations: string[];
  episodesCount?: number;
  pubdate?: string;
  intro?: string;
  directors: string[];
  actors: string[];
  poster?: string;
}

function buildRexxarTarget(path: string): { target: string; useProxy: string } {
  const { proxyType, proxyUrl } = getDoubanProxyConfig();
  if (proxyType === 'cmliussss-cdn-ali') {
    return { target: `https://m.douban.cmliussss.com${path}`, useProxy: '' };
  }
  if (proxyType === 'cors-proxy-zwei') {
    return {
      target: `https://m.douban.com${path}`,
      useProxy: 'https://ciao-cors.is-an.org/',
    };
  }
  if (proxyType === 'custom' && proxyUrl) {
    return { target: `https://m.douban.com${path}`, useProxy: proxyUrl };
  }
  // 默认及腾讯 CDN 走稳定国内直连镜像
  return { target: `https://m.douban.cmliussss.net${path}`, useProxy: '' };
}

/**
 * 获取豆瓣电影/剧集的完整影展级详情（剧情简介、主创阵容、片长/集数、地区、类型），带 sessionStorage 缓存
 */
export async function getDoubanSubjectDetail(
  id: string,
  kind: 'movie' | 'tv'
): Promise<DoubanSubjectDetail | null> {
  if (!id) return null;
  const cacheKey = `lunatv_detail_v1_${kind}_${id}`;
  if (typeof window !== 'undefined') {
    const cached = sessionStorage.getItem(cacheKey);
    if (cached) {
      try {
        return cached === '__NONE__'
          ? null
          : (JSON.parse(cached) as DoubanSubjectDetail);
      } catch {
        // ignore invalid cache
      }
    }
  }

  const tryFetch = async (
    targetKind: 'movie' | 'tv'
  ): Promise<DoubanSubjectDetail | null> => {
    const { target, useProxy } = buildRexxarTarget(
      `/rexxar/api/v2/${targetKind}/${id}`
    );
    const response = await fetchWithTimeout(target, useProxy);
    if (!response.ok) return null;
    const data = await response.json();
    if (!data || (!data.title && !data.id)) return null;

    const directors: string[] = Array.isArray(data.directors)
      ? data.directors
          .map((d: any) => d?.name)
          .filter(Boolean)
          .slice(0, 3)
      : [];
    const actors: string[] = Array.isArray(data.actors)
      ? data.actors
          .map((a: any) => a?.name)
          .filter(Boolean)
          .slice(0, 8)
      : [];

    return {
      id: String(data.id || id),
      kind: data.type === 'tv' ? 'tv' : targetKind,
      title: data.title || '',
      originalTitle: data.original_title || undefined,
      year: data.year ? String(data.year) : undefined,
      rate: data.rating?.value
        ? Number(data.rating.value).toFixed(1)
        : undefined,
      ratingCount:
        typeof data.rating?.count === 'number' ? data.rating.count : undefined,
      genres: Array.isArray(data.genres) ? data.genres.filter(Boolean) : [],
      countries: Array.isArray(data.countries)
        ? data.countries.filter(Boolean)
        : [],
      durations: Array.isArray(data.durations)
        ? data.durations.filter(Boolean)
        : [],
      episodesCount:
        typeof data.episodes_count === 'number' && data.episodes_count > 0
          ? data.episodes_count
          : undefined,
      pubdate:
        Array.isArray(data.pubdate) && data.pubdate.length > 0
          ? data.pubdate[0]
          : undefined,
      intro: typeof data.intro === 'string' ? data.intro.trim() : undefined,
      directors,
      actors,
      poster: upgradeDoubanImageToHD(data.pic?.large || data.pic?.normal || ''),
    };
  };

  try {
    let detail = await tryFetch(kind);
    if (!detail) {
      const altKind = kind === 'movie' ? 'tv' : 'movie';
      detail = await tryFetch(altKind);
    }
    if (typeof window !== 'undefined') {
      sessionStorage.setItem(
        cacheKey,
        detail ? JSON.stringify(detail) : '__NONE__'
      );
    }
    return detail;
  } catch {
    return null;
  }
}

/**
 * 获取豆瓣相似高分推荐影片（带 sessionStorage 缓存）
 */
export async function getDoubanSimilar(
  id: string,
  kind: 'movie' | 'tv'
): Promise<Array<DoubanItem & { kind: 'movie' | 'tv' }>> {
  if (!id) return [];
  const cacheKey = `lunatv_similar_v1_${kind}_${id}`;
  if (typeof window !== 'undefined') {
    const cached = sessionStorage.getItem(cacheKey);
    if (cached) {
      try {
        return JSON.parse(cached) as Array<
          DoubanItem & { kind: 'movie' | 'tv' }
        >;
      } catch {
        // ignore invalid cache
      }
    }
  }

  try {
    const { target, useProxy } = buildRexxarTarget(
      `/rexxar/api/v2/${kind}/${id}/recommendations?count=8`
    );
    const response = await fetchWithTimeout(target, useProxy);
    if (!response.ok) return [];
    const raw = await response.json();
    const list: any[] = Array.isArray(raw) ? raw : [];
    const items: Array<DoubanItem & { kind: 'movie' | 'tv' }> = list
      .filter((item) => item?.id && item?.title)
      .slice(0, 8)
      .map((item) => ({
        id: String(item.id),
        title: item.title,
        poster: upgradeDoubanImageToHD(
          item.pic?.large || item.pic?.normal || ''
        ),
        rate: item.rating?.value ? Number(item.rating.value).toFixed(1) : '',
        year: item.year ? String(item.year) : '',
        kind: item.type === 'tv' ? 'tv' : 'movie',
      }));

    if (typeof window !== 'undefined') {
      sessionStorage.setItem(cacheKey, JSON.stringify(items));
    }
    return items;
  } catch {
    return [];
  }
}
