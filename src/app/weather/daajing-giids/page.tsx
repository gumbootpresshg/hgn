import CommunityWeatherDashboard from "@/components/CommunityWeatherDashboard"
import { weatherLocations } from "@/lib/haida-weather-data"

export const dynamic = "force-dynamic"

export default function TownWeatherPage() {
  const location = weatherLocations.find(item => item.slug === "daajing-giids")!
  return <CommunityWeatherDashboard location={location} />
}
