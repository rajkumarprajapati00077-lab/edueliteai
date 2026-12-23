/**
 * Temporary winter look (added 23 Dec 2026 at raj's request).
 *
 * Everything winter-related reads this one flag: the snowfall overlay
 * (src/components/WinterSnow.tsx), the hero frost glow + "Winter Study
 * Season" badge (src/pages/Landing.tsx) and the snowflake on the logo
 * (src/components/Logo.tsx).
 *
 * To remove the winter look after the season: set WINTER_THEME to false
 * and rebuild/redeploy. To delete it entirely, also remove those three
 * usages and this file.
 */
export const WINTER_THEME = true;
