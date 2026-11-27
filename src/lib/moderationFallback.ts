// Offline safety net used when no working OpenAI key is configured.
// It is intentionally conservative: it only blocks clear threats, slurs and
// sexual content involving minors so normal conversation is never interrupted.

type Rule = { reason: string; pattern: RegExp };

const RULES: Rule[] = [
  { reason: 'Threats of violence', pattern: /\b(i('m| am)? (gonna|going to|will) (kill|hurt|beat|stab|shoot|rape) (you|u|him|her|them))\b/i },
  { reason: 'Threats of violence', pattern: /\b(kill|shoot|stab|rape) (you|u)\b/i },
  { reason: 'Threats of violence', pattern: /\b(go (and )?die|kill yourself|kys)\b/i },
  { reason: 'Self-harm', pattern: /\b(i (want to|will|might) (die|kill myself|end my life)|suicide)\b/i },
  { reason: 'Sexual content involving minors', pattern: /\b(child porn(ography)?|cp|underage (sex|nudes?)|loli)\b/i },
  { reason: 'Sexual content', pattern: /\b(nudes?|sex chat|sexting|porn)\b/i },
  { reason: 'Harassment', pattern: /\b(f+u+c+k+ (you|u)|motherf+u+c+k+e+r|bitch|bastard|asshole|son of a bitch)\b/i },
  { reason: 'Harassment', pattern: /\b(madarchod|madarch0d|bhenchod|behenchod|chutiya|chutiy+a|gandu|harami)\b/i },
  { reason: 'Harassment', pattern: /\b(vedhava|thevidiya|otha|punda|pooka)\b/i },
  { reason: 'Hateful content', pattern: /\b(terrorist scum|filthy (muslim|hindu|christian|jew)|go back to your country)\b/i },
];

export function localModeration(text: string): { flagged: boolean; reasons: string[] } {
  if (!text) return { flagged: false, reasons: [] };
  const reasons = new Set<string>();
  for (const rule of RULES) {
    if (rule.pattern.test(text)) reasons.add(rule.reason);
  }
  return { flagged: reasons.size > 0, reasons: [...reasons] };
}
