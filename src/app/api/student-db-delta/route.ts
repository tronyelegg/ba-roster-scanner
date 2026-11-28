import { NextResponse } from 'next/server';
import { ensureLatestSchalePresets } from '@/lib/schaleDelta';

export async function GET() {
  const result = await ensureLatestSchalePresets();
  return NextResponse.json(result);
}
