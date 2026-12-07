import { isSharePath } from './postNavigation.mjs';

const protectedLocation = /^\/(?:posts|explore(?:\/people)?|reels|stories|profile\/(?!\.{1,2}$)[\w.-]+|chat(?:\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})?|channels|notifications|saved|settings(?:\/story-history)?|dashboard\/professional|auth\/reset)$/i;

export function authenticatorPath(next = '/posts') {
  return `/auth/verify?${new URLSearchParams({ next: authenticatorDestination(next) })}`;
}

export function authenticatorDestination(value) {
  if (typeof value === 'string' && value === value.trim() && (isSharePath(value) || protectedLocation.test(value))) {
    return value;
  }
  return '/posts';
}
