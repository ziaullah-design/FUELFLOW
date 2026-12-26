export function assertDemoSeedAllowed(envVars: Record<string, string | undefined> = process.env): void {
  const isProduction = envVars.NODE_ENV === 'production' || envVars.APP_ENV === 'production';
  if (isProduction && envVars.ALLOW_DEMO_SEED !== 'true') {
    throw new Error(
      'SAFETY BLOCK: Demo seed script cannot run when NODE_ENV=production or APP_ENV=production unless ALLOW_DEMO_SEED=true is explicitly provided.'
    );
  }
}
