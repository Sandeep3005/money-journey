/**
 * NotFound — 404 page for unmatched routes.
 * Shown when a user navigates to a path that doesn't exist in the router.
 */
export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="text-center">
        <h1 className="text-2xl font-bold text-foreground mb-2">Page Not Found</h1>
        <p className="text-muted-foreground">This page doesn&apos;t exist.</p>
      </div>
    </div>
  );
}
