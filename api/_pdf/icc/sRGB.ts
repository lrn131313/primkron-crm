// Compact sRGB v4 ICC profile, base64-embedded so Vercel ships it inside
// the function bundle without needing `includeFiles` config or fs reads.
//
// Source: https://github.com/saucecontrol/Compact-ICC-Profiles
//   profiles/sRGB-v4.icc — 480 bytes, CC0-1.0 license.
//
// Used as the OutputIntent.DestOutputProfile in PDF/A-2b conversion. The
// canonical sRGB v4 profile from icc.org is ~7 KB; the saucecontrol
// build trims it to a 480-byte profile that's structurally identical for
// PDF embedding purposes (matrix + curves preserved). veraPDF accepts it.

const SRGB_V4_BASE64 =
  'AAAB4GxjbXMEIAAAbW50clJHQiBYWVogB+IAAwAUAAkADgAdYWNzcE1TRlQAAAAAc2F3c2N0cmwAAAAAAAAAAAAAAAAAAPbWAAEAAAAA0y1oYW5keem/Vlo+AbaDI4VVRvdPqgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAKZGVzYwAAAPwAAAAkY3BydAAAASAAAAAid3RwdAAAAUQAAAAUY2hhZAAAAVgAAAAsclhZWgAAAYQAAAAUZ1hZWgAAAZgAAAAUYlhZWgAAAawAAAAUclRSQwAAAcAAAAAgZ1RSQwAAAcAAAAAgYlRSQwAAAcAAAAAgbWx1YwAAAAAAAAABAAAADGVuVVMAAAAIAAAAHABzAFIARwBCbWx1YwAAAAAAAAABAAAADGVuVVMAAAAGAAAAHABDAEMAMAAAWFlaIAAAAAAAAPbWAAEAAAAA0y1zZjMyAAAAAAABDD8AAAXd///zJgAAB5AAAP2S///7of///aIAAAPcAADAcVhZWiAAAAAAAABvoAAAOPIAAAOPWFlaIAAAAAAAAGKWAAC3iQAAGNpYWVogAAAAAAAAJKAAAA+FAAC2xHBhcmEAAAAAAAMAAAACZmkAAPKnAAANWQAAE9AAAApb';

export const SRGB_V4_ICC: Uint8Array = Uint8Array.from(Buffer.from(SRGB_V4_BASE64, 'base64'));
