export type DeliveryMapLocation = {
  latitude: number;
  longitude: number;
};

export function isDeliveryMapLocation(
  value: unknown
): value is DeliveryMapLocation {
  if (!value || typeof value !== "object") return false;

  const location = value as Record<string, unknown>;
  return (
    typeof location.latitude === "number" &&
    Number.isFinite(location.latitude) &&
    location.latitude >= -90 &&
    location.latitude <= 90 &&
    typeof location.longitude === "number" &&
    Number.isFinite(location.longitude) &&
    location.longitude >= -180 &&
    location.longitude <= 180
  );
}
