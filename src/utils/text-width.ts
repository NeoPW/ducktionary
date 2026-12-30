/**
 * Rough width of a short chart label in the app's sans font (Nunito). SVG text can't be measured before
 * it is drawn; this errs slightly wide, so labels judged to fit really do.
 */
export function textWidth(text: string, fontSize: number): number {
  let em = 0;
  for (const char of text) {
    if (/[MWmw¼½¾]/.test(char)) em += 0.9;
    else if (/[A-Z€<≤+–]/.test(char)) em += 0.7;
    else if (/[ijlrtfI.,’ ]/.test(char)) em += 0.38;
    else em += 0.6;
  }
  return em * fontSize;
}
