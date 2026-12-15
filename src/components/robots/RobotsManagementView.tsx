import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Search,
  Plus,
  Download,
  Upload,
  Trash2,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Cpu,
  BrainCircuit,
  Edit3,
  ArrowLeft,
  Wrench,
  X,
} from 'lucide-react';
import { fleetApi } from '../../services/fleetApi';
import { ApiClientError } from '../../services/apiClient';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { TableSkeleton } from '../common/Skeleton';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { AreaTrendChart } from '../charts/FleetCharts';
import { exportToCsv, exportToExcel } from '../../utils/exportUtils';
import { PermissionKeys } from '../../types/auth.types';
import type { Robot, RobotDetailBundle, RobotStatus } from '../../types/fleet.types';
import type { AppTab } from '../common/CommandPalette';

interface RobotsManagementViewProps {
  initialSelectedRobotId?: string | null;
  onNavigate: (tab: AppTab, robotId?: string) => void;
}

const STATUS_OPTIONS: RobotStatus[] = ['HEALTHY', 'WARNING', 'FAULTY', 'CRITICAL', 'OFFLINE', 'MAINTENANCE'];

export function RobotsManagementView({ initialSelectedRobotId, onNavigate }: RobotsManagementViewProps) {
  const { hasPermission } = useAuth();
  const { pushToast } = useToast();

  const canWrite = hasPermission(PermissionKeys.FLEET_WRITE);
  const canDelete = hasPermission(PermissionKeys.FLEET_DELETE);
  const canMaintain = hasPermission(PermissionKeys.MAINTENANCE_WRITE);

  const [robots, setRobots] = useState<Robot[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  // Filters & Pagination
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [status, setStatus] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [minHealth, setMinHealth] = useState('');
  const [sortBy, setSortBy] = useState('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  // Bulk Selection & Delete Confirm
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmDeleteIds, setConfirmDeleteIds] = useState<string[] | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Robot Profile Detail View
  const [detailBundle, setDetailBundle] = useState<RobotDetailBundle | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Add / Edit Modal
  const [editingRobot, setEditingRobot] = useState<Robot | null>(null);
  const [showFormModal, setShowFormModal] = useState(false);
  const [formState, setFormState] = useState({
    serialCode: '',
    name: '',
    model: '',
    manufacturer: 'ABB Robotics',
    department: 'Powertrain Assembly',
    zone: 'Bay A-01',
    status: 'HEALTHY' as RobotStatus,
    healthScore: 95,
    batteryLevel: 90,
    runtimeHours: 120,
    firmwareVersion: 'v4.8.2',
  });

  // Bulk Import Modal
  const [showImportModal, setShowImportModal] = useState(false);
  const [importText, setImportText] = useState(
    'RT-NEW-901,Spot Scout 14,Spot Enterprise,Boston Dynamics,Logistics & AGV,Yard F-04,HEALTHY,97,94'
  );

  // Schedule Maintenance Form inside Profile
  const [mntTitle, setMntTitle] = useState('');
  const [mntType, setMntType] = useState<'PREVENTIVE' | 'PREDICTIVE' | 'CORRECTIVE' | 'CALIBRATION'>('PREVENTIVE');
  const [mntPriority, setMntPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'>('MEDIUM');
  const [mntDate, setMntDate] = useState(() => new Date(Date.now() + 86400 * 1000).toISOString().slice(0, 10));

  const loadRobots = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fleetApi.listRobots({
        search,
        department,
        status,
        manufacturer,
        minHealth,
        sortBy,
        sortDir,
        page,
        pageSize,
      });
      setRobots(res.robots);
      setTotal(res.total);
    } catch (err) {
      pushToast({
        title: 'Unable to load robots',
        description: err instanceof ApiClientError ? err.message : 'Network error',
        variant: 'error',
      });
    } finally {
      setIsLoading(false);
    }
  }, [search, department, status, manufacturer, minHealth, sortBy, sortDir, page, pushToast]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadRobots();
    }, 160);
    return () => clearTimeout(t);
  }, [loadRobots]);

  const openRobotProfile = useCallback(
    async (robotId: string) => {
      setLoadingDetail(true);
      try {
        const bundle = await fleetApi.getRobotDetail(robotId);
        setDetailBundle(bundle);
      } catch (err) {
        pushToast({
          title: 'Failed to load robot profile',
          description: err instanceof ApiClientError ? err.message : 'Not found',
          variant: 'error',
        });
      } finally {
        setLoadingDetail(false);
      }
    },
    [pushToast]
  );

  useEffect(() => {
    if (initialSelectedRobotId) {
      void openRobotProfile(initialSelectedRobotId);
    }
  }, [initialSelectedRobotId, openRobotProfile]);

  function handleSort(column: string) {
    if (sortBy === column) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(column);
      setSortDir('asc');
    }
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function toggleSelectAll() {
    if (selectedIds.length === robots.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(robots.map((r) => r.id));
    }
  }

  function openCreateModal() {
    setEditingRobot(null);
    setFormState({
      serialCode: `RT-UNIT-${Math.floor(1000 + Math.random() * 8999)}`,
      name: '',
      model: '',
      manufacturer: 'ABB Robotics',
      department: 'Powertrain Assembly',
      zone: 'Bay A-01',
      status: 'HEALTHY',
      healthScore: 95,
      batteryLevel: 90,
      runtimeHours: 0,
      firmwareVersion: 'v4.8.2',
    });
    setShowFormModal(true);
  }

  function openEditModal(r: Robot) {
    setEditingRobot(r);
    setFormState({
      serialCode: r.serialCode,
      name: r.name,
      model: r.model,
      manufacturer: r.manufacturer,
      department: r.department,
      zone: r.zone,
      status: r.status,
      healthScore: r.healthScore,
      batteryLevel: r.batteryLevel,
      runtimeHours: r.runtimeHours,
      firmwareVersion: r.firmwareVersion,
    });
    setShowFormModal(true);
  }

  async function handleSaveRobot(e: FormEvent) {
    e.preventDefault();
    try {
      if (editingRobot) {
        await fleetApi.updateRobot(editingRobot.id, formState);
        pushToast({ title: 'Robot updated', description: `${formState.name} configuration saved.`, variant: 'success' });
      } else {
        await fleetApi.createRobot(formState);
        pushToast({ title: 'Robot registered', description: `${formState.name} added to fleet.`, variant: 'success' });
      }
      setShowFormModal(false);
      void loadRobots();
    } catch (err) {
      pushToast({
        title: 'Save failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to save robot',
        variant: 'error',
      });
    }
  }

  async function handleConfirmDelete() {
    if (!confirmDeleteIds || confirmDeleteIds.length === 0) return;
    setIsDeleting(true);
    try {
      if (confirmDeleteIds.length === 1) {
        await fleetApi.deleteRobot(confirmDeleteIds[0]);
      } else {
        await fleetApi.bulkDeleteRobots(confirmDeleteIds);
      }
      pushToast({
        title: 'Robots removed',
        description: `Removed ${confirmDeleteIds.length} unit(s) from active fleet.`,
        variant: 'info',
      });
      setSelectedIds([]);
      setConfirmDeleteIds(null);
      if (detailBundle && confirmDeleteIds.includes(detailBundle.robot.id)) {
        setDetailBundle(null);
      }
      void loadRobots();
    } catch (err) {
      pushToast({
        title: 'Delete failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to delete robots',
        variant: 'error',
      });
    } finally {
      setIsDeleting(false);
    }
  }

  async function handleBulkImport(e: FormEvent) {
    e.preventDefault();
    const lines = importText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const parsed = lines.map((line) => {
      const [serialCode, name, model, manufacturerVal, dept, zone, statusVal, healthVal, battVal] = line
        .split(',')
        .map((c) => c.trim());
      return {
        serialCode,
        name,
        model: model || 'IRB 6700',
        manufacturer: manufacturerVal || 'ABB Robotics',
        department: dept || 'Operations',
        zone: zone || 'Zone 1',
        status: (STATUS_OPTIONS.includes(statusVal as RobotStatus) ? statusVal : 'HEALTHY') as RobotStatus,
        healthScore: Number(healthVal) || 95,
        batteryLevel: Number(battVal) || 90,
      };
    });

    try {
      const res = await fleetApi.bulkImportRobots(parsed);
      pushToast({
        title: 'Bulk import complete',
        description: `Imported ${res.imported} robot(s), skipped ${res.skipped}.`,
        variant: 'success',
      });
      setShowImportModal(false);
      void loadRobots();
    } catch (err) {
      pushToast({
        title: 'Import failed',
        description: err instanceof ApiClientError ? err.message : 'Check CSV line formatting',
        variant: 'error',
      });
    }
  }

  async function handleScheduleMaintenance(e: FormEvent) {
    e.preventDefault();
    if (!detailBundle) return;
    try {
      await fleetApi.createMaintenance({
        robotId: detailBundle.robot.id,
        title: mntTitle,
        maintenanceType: mntType,
        priority: mntPriority,
        scheduledDate: mntDate,
        notes: 'Scheduled from Robot Profile',
      });
      setMntTitle('');
      pushToast({ title: 'Maintenance scheduled', variant: 'success' });
      void openRobotProfile(detailBundle.robot.id);
    } catch (err) {
      pushToast({
        title: 'Schedule failed',
        description: err instanceof ApiClientError ? err.message : 'Unable to schedule maintenance',
        variant: 'error',
      });
    }
  }

  function handleExport(type: 'csv' | 'excel') {
    const headers = ['Serial Code', 'Name', 'Model', 'Manufacturer', 'Department', 'Zone', 'Status', 'Health %', 'Battery %', 'Runtime Hrs'];
    const rows = robots.map((r) => [
      r.serialCode,
      r.name,
      r.model,
      r.manufacturer,
      r.department,
      r.zone,
      r.status,
      r.healthScore,
      r.batteryLevel,
      r.runtimeHours,
    ]);
    if (type === 'csv') {
      exportToCsv('robotrust-fleet.csv', headers, rows);
    } else {
      exportToExcel('robotrust-fleet.xls', 'Robotic Fleet', headers, rows);
    }
    pushToast({ title: `Exported ${type.toUpperCase()}`, description: `${robots.length} robot rows exported.`, variant: 'info' });
  }

  // Robot Profile Sub-Page View
  if (detailBundle || loadingDetail) {
    if (loadingDetail || !detailBundle) {
      return <TableSkeleton rows={6} columns={4} />;
    }
    const { robot, latestSensor, sensorHistory, faults, maintenance } = detailBundle;

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => setDetailBundle(null)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Fleet Table
            </button>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              {robot.name}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
              {robot.serialCode} · {robot.manufacturer} {robot.model} · {robot.department} ({robot.zone})
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('digital-twin', robot.id)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Cpu className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Open Digital Twin</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('ai-predictions', robot.id)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors"
            >
              <BrainCircuit className="w-3.5 h-3.5" />
              <span>AI Diagnostic</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <span className="text-xs text-slate-500 dark:text-slate-400">Status</span>
            <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">{robot.status}</p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <span className="text-xs text-slate-500 dark:text-slate-400">Health Score</span>
            <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-slate-100">
              {robot.healthScore}%
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <span className="text-xs text-slate-500 dark:text-slate-400">Battery SoC</span>
            <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-slate-100">
              {robot.batteryLevel}%
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <span className="text-xs text-slate-500 dark:text-slate-400">Runtime / Firmware</span>
            <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-slate-100">
              {robot.runtimeHours}h · {robot.firmwareVersion}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Motor Temp &amp; Battery History
            </h2>
            <AreaTrendChart
              data={[...sensorHistory]
                .reverse()
                .map((s) => ({
                  label: new Date(s.recordedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                  value: s.batteryPct,
                  secondaryValue: s.motorTempC,
                }))}
              primaryLabel="Battery %"
              secondaryLabel="Motor °C"
              strokeColor="#16A34A"
              secondaryStrokeColor="#D97706"
            />
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Latest Telemetry Channels
            </h2>
            {latestSensor ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                {[
                  ['Motor Temp', `${latestSensor.motorTempC} °C`],
                  ['Vibration', `${latestSensor.vibrationMmS} mm/s`],
                  ['Motor Load', `${latestSensor.motorLoadPct}%`],
                  ['CPU / RAM', `${latestSensor.cpuUsagePct}% / ${latestSensor.ramUsagePct}%`],
                  ['Bus Voltage', `${latestSensor.voltageV} V`],
                  ['Current Draw', `${latestSensor.currentA} A`],
                  ['Latency', `${latestSensor.networkLatencyMs} ms`],
                  ['Signal', `${latestSensor.signalStrengthDbm} dBm`],
                  ['Humidity', `${latestSensor.humidityPct}%`],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5">
                    <span className="text-slate-500 dark:text-slate-400 block">{k}</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">{v}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">No sensor samples recorded.</p>
            )}
          </div>
        </div>

        {/* Faults & Maintenance History */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Fault History</h2>
            {faults.length === 0 ? (
              <p className="text-xs text-slate-500">No faults recorded for this unit.</p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {faults.map((f) => (
                  <div key={f.id} className="py-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {f.code} · {f.subsystem}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {f.severity} · {f.status}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-400">{f.description}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Wrench className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Maintenance History &amp; Dispatch</h2>
            </div>

            {canMaintain && (
              <form onSubmit={handleScheduleMaintenance} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={mntTitle}
                  onChange={(e) => setMntTitle(e.target.value)}
                  placeholder="Task title..."
                  className="sm:col-span-3 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
                <select
                  value={mntType}
                  onChange={(e) => setMntType(e.target.value as typeof mntType)}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                >
                  <option value="PREVENTIVE">Preventive</option>
                  <option value="PREDICTIVE">Predictive</option>
                  <option value="CORRECTIVE">Corrective</option>
                  <option value="CALIBRATION">Calibration</option>
                </select>
                <select
                  value={mntPriority}
                  onChange={(e) => setMntPriority(e.target.value as typeof mntPriority)}
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                >
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="URGENT">Urgent</option>
                </select>
                <div className="flex gap-1.5">
                  <input
                    type="date"
                    value={mntDate}
                    onChange={(e) => setMntDate(e.target.value)}
                    className="flex-1 px-2 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
                  >
                    Add
                  </button>
                </div>
              </form>
            )}

            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {maintenance.map((m) => (
                <div key={m.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 dark:text-slate-100 truncate">{m.title}</p>
                    <p className="text-slate-500 dark:text-slate-400">
                      {m.maintenanceType} · {m.priority}
                    </p>
                  </div>
                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                    {m.scheduledDate} · {m.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Fleet &amp; Robot Management
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 tabular-nums">
            Manage {total} robotic units across departments with bulk operations, telemetry profiles, and exports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleExport('csv')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => handleExport('excel')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Excel</span>
          </button>
          {canWrite && (
            <>
              <button
                type="button"
                onClick={() => setShowImportModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Bulk Import</span>
              </button>
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Robot</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Advanced Search & Filtering Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search name, serial code, model, zone..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          />
        </div>

        <select
          value={department}
          onChange={(e) => {
            setDepartment(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by department"
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
        >
          <option value="">All Departments</option>
          <option value="Powertrain Assembly">Powertrain Assembly</option>
          <option value="Battery Cell Line">Battery Cell Line</option>
          <option value="Logistics & AGV">Logistics &amp; AGV</option>
          <option value="Paint & Surface">Paint &amp; Surface</option>
          <option value="Cleanroom Metrology">Cleanroom Metrology</option>
        </select>

        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by status"
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
        >
          <option value="">All Statuses</option>
          {STATUS_OPTIONS.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>

        <div className="flex gap-2">
          <select
            value={manufacturer}
            onChange={(e) => {
              setManufacturer(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by manufacturer"
            className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          >
            <option value="">All OEMs</option>
            <option value="ABB Robotics">ABB Robotics</option>
            <option value="KUKA">KUKA</option>
            <option value="FANUC">FANUC</option>
            <option value="Universal Robots">Universal Robots</option>
            <option value="Boston Dynamics">Boston Dynamics</option>
            <option value="Mobile Industrial">Mobile Industrial</option>
          </select>

          <input
            type="number"
            min={0}
            max={100}
            value={minHealth}
            onChange={(e) => {
              setMinHealth(e.target.value);
              setPage(1);
            }}
            placeholder="Min %"
            aria-label="Minimum health percentage"
            className="w-20 px-2.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          />
        </div>
      </div>

      {/* Bulk Action Strip */}
      {selectedIds.length > 0 && canDelete && (
        <div className="flex items-center justify-between rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 px-4 py-2.5 text-xs">
          <span className="font-medium text-slate-900 dark:text-slate-100 tabular-nums">
            {selectedIds.length} unit(s) selected
          </span>
          <button
            type="button"
            onClick={() => setConfirmDeleteIds(selectedIds)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium rounded-lg bg-rose-600 hover:bg-rose-700 text-white transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Bulk Delete</span>
          </button>
        </div>
      )}

      {/* Data Table */}
      {isLoading ? (
        <TableSkeleton rows={6} columns={7} />
      ) : robots.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">No matching robots</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Try clearing filters or add a new robotic unit.</p>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4 w-10">
                  <input
                    type="checkbox"
                    aria-label="Select all rows"
                    checked={robots.length > 0 && selectedIds.length === robots.length}
                    onChange={toggleSelectAll}
                    className="rounded border-slate-300 dark:border-slate-700"
                  />
                </th>
                {[
                  ['name', 'Robot / Serial'],
                  ['department', 'Department'],
                  ['status', 'Status'],
                  ['healthScore', 'Health'],
                  ['batteryLevel', 'Battery'],
                  ['runtimeHours', 'Runtime'],
                ].map(([colKey, label]) => (
                  <th key={colKey} className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => handleSort(colKey)}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100"
                    >
                      <span>{label}</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                ))}
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
              {robots.map((r) => {
                const statusColor =
                  r.status === 'HEALTHY'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : r.status === 'CRITICAL'
                      ? 'text-rose-600 dark:text-rose-400'
                      : r.status === 'FAULTY' || r.status === 'WARNING'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-slate-500 dark:text-slate-400';

                return (
                  <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3 px-4">
                      <input
                        type="checkbox"
                        aria-label={`Select ${r.name}`}
                        checked={selectedIds.includes(r.id)}
                        onChange={() => toggleSelect(r.id)}
                        className="rounded border-slate-300 dark:border-slate-700"
                      />
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => void openRobotProfile(r.id)}
                        className="text-left group"
                      >
                        <p className="font-medium text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                          {r.name}
                        </p>
                        <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                          {r.serialCode} · {r.manufacturer}
                        </p>
                      </button>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                      <p>{r.department}</p>
                      <p className="text-slate-400">{r.zone}</p>
                    </td>
                    <td className={`py-3 px-4 text-xs font-semibold ${statusColor}`}>{r.status}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-900 dark:text-slate-100">
                      {r.healthScore}%
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-900 dark:text-slate-100">
                      {r.batteryLevel}%
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                      {r.runtimeHours}h
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onNavigate('digital-twin', r.id)}
                          title="Open Digital Twin"
                          className="p-1.5 rounded-md text-slate-500 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Cpu className="w-4 h-4" />
                        </button>
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() => openEditModal(r)}
                            title="Edit Robot"
                            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteIds([r.id])}
                            title="Delete Robot"
                            className="p-1.5 rounded-md text-slate-500 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
        <span className="tabular-nums">
          Page {page} of {totalPages} · {total} total robots
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 disabled:opacity-40"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Prev</span>
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 disabled:opacity-40"
          >
            <span>Next</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Add / Edit Robot Modal */}
      {showFormModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">{editingRobot ? 'Edit Robot Unit' : 'Register New Robot'}</h2>
              <button type="button" onClick={() => setShowFormModal(false)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveRobot} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Serial Code</label>
                <input
                  type="text"
                  required
                  value={formState.serialCode}
                  onChange={(e) => setFormState({ ...formState, serialCode: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Robot Name</label>
                <input
                  type="text"
                  required
                  value={formState.name}
                  onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Model</label>
                <input
                  type="text"
                  required
                  value={formState.model}
                  onChange={(e) => setFormState({ ...formState, model: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Manufacturer</label>
                <input
                  type="text"
                  required
                  value={formState.manufacturer}
                  onChange={(e) => setFormState({ ...formState, manufacturer: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Department</label>
                <input
                  type="text"
                  required
                  value={formState.department}
                  onChange={(e) => setFormState({ ...formState, department: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Zone</label>
                <input
                  type="text"
                  required
                  value={formState.zone}
                  onChange={(e) => setFormState({ ...formState, zone: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Status</label>
                <select
                  value={formState.status}
                  onChange={(e) => setFormState({ ...formState, status: e.target.value as RobotStatus })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
                >
                  {STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Health Score (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.1"
                  value={formState.healthScore}
                  onChange={(e) => setFormState({ ...formState, healthScore: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Battery Level (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.1"
                  value={formState.batteryLevel}
                  onChange={(e) => setFormState({ ...formState, batteryLevel: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Firmware</label>
                <input
                  type="text"
                  value={formState.firmwareVersion}
                  onChange={(e) => setFormState({ ...formState, firmwareVersion: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 font-mono"
                />
              </div>

              <div className="sm:col-span-2 flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowFormModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700"
                >
                  {editingRobot ? 'Save Changes' : 'Register Robot'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Import Modal */}
      {showImportModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Bulk Import Robots (CSV)</h2>
              <button type="button" onClick={() => setShowImportModal(false)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Format per line: <code className="font-mono">serialCode,name,model,manufacturer,department,zone,status,healthScore,batteryLevel</code>
            </p>
            <form onSubmit={handleBulkImport} className="space-y-3">
              <textarea
                rows={5}
                required
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowImportModal(false)} className="px-4 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700">
                  Import Batch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDeleteIds)}
        title="Confirm Robot Deletion"
        description={`Permanently remove ${confirmDeleteIds?.length || 0} robotic unit(s) and associated telemetry records?`}
        confirmLabel="Delete"
        destructive
        isBusy={isDeleting}
        onCancel={() => setConfirmDeleteIds(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
