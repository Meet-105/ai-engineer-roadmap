import { createContext } from '../lib/preact.js';

/**
 * Data the GenUI components need while rendering one shared answer:
 *   components  resolved results keyed by __resolutionId (links, images, entities, citations)
 *   widgets     client widgets keyed by invocationId (code blocks, charts)
 *   onFollowup  called with the follow-up prompt when a suggested follow-up is pressed
 */
export const GenUIContext = createContext({ components: {}, widgets: {}, onFollowup: null });
export const RadioGroupContext = createContext(null);

/** Clean reading view settings for one guide (see editorial.js); null renders the answer untouched. */
export const EditorialContext = createContext(null);
/** Set by editorial.js around blocks whose web-search images are collapsed. */
export const ImageScopeContext = createContext({ hidden: false, keep: null });
