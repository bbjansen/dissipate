'use client'

import { ReportScheduleManager } from '@/features/reports/ReportScheduleManager'
import { ReportLibrary } from '@/features/reports/ReportLibrary'

export default function ReportsPage() {
  return (
    <div className="flex flex-col gap-6 p-6 min-h-screen">
      <div>
        <h1 className="text-xl font-bold text-white">Reports</h1>
        <p className="text-xs text-gray-500 mt-0.5">
          Schedule automated reports and browse previously generated documents
        </p>
      </div>

      <ReportScheduleManager />
      <ReportLibrary />
    </div>
  )
}
