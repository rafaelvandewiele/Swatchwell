# Palette confirmation and reviewed seasonal matching

Reported issue: the automatic assessment repeatedly returned Bright Spring for a user who did not find that palette suitable. We did not access the user's private answers and cannot infer their actual season from the report alone.

## Algorithm
Version 3 is selected only when starting or editing an assessment, so existing v1/v2 stored automatic results are not silently changed. Bright Spring and Bright Winter share the same contrast target; the temperature axis must distinguish them. Missing or near-neutral temperature is explicitly tentative, and the closest opposite-temperature candidate is presented. A bright automatic candidate now requires a positive direct colour comparison and a combined chroma score of at least 0.65. This threshold is an editorial heuristic, not a clinically or statistically validated cutoff. Moderate chroma or high natural contrast on their own do not justify a bright profile. All twelve remain available for user review.

## Confirmation
After the questionnaire and from an existing result ("This palette does not suit me"), the user can inspect all twelve actual wardrobe palettes. The automatic suggestion and available alternative are identified. The user can keep the automatic recommendation or choose a preferred styling palette, then explicitly save. This choice is stored as optional `preferredSubSeason` in the same profile JSON, never as fabricated questionnaire answers. The recomputed result records the original recommendation separately. Removing the preference restores the unchanged automatic assessment. Retaking the analysis clears the preference and activates the reviewed algorithm. All writes still use the existing account-bound conflict-checked transport. No migrations, third-party services or new dependencies are needed.

## Limitations
A questionnaire and screen swatches cannot guarantee a personal season. Fabric comparisons in consistent lighting and independent expert assessments would be needed to validate accuracy. The user choice is a styling preference, not verified evidence of skin undertone. Native changes require their normal app release. Synthetic tests cover classification, temperature ties, strong-versus-moderate chroma, stored profile compatibility, preference round trip and review choices.
