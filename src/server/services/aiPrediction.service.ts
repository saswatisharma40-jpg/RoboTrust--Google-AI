import { GoogleGenAI, Type } from '@google/genai';
import { env } from '../config/env.ts';
import { fleetRepository } from '../repositories/fleet.repository.ts';
import { auditRepository } from '../repositories/audit.repository.ts';
import { AppError, NotFoundError } from '../utils/errors.ts';
import type { PredictionRecord, RiskLevel } from '../../types/fleet.types.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY || env.geminiApiKey;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new AppError(
      'GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets to run live AI predictive diagnostics.',
      503,
      'GEMINI_API_KEY_MISSING'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export const aiPredictionService = {
  async runDiagnosticForRobot(
    robotId: string,
    actor: { userId: string; email: string; ipAddress: string }
  ): Promise<PredictionRecord> {
    const robot = fleetRepository.findRobotById(robotId);
    if (!robot) throw new NotFoundError('Robot not found');

    const sensors = fleetRepository.getSensorsForRobot(robotId, 8);
    const faults = fleetRepository.listFaults(robotId);
    const latest = sensors[0];

    const ai = getGeminiClient();

    const prompt = [
      `Analyze this industrial robot telemetry and return a calibrated predictive maintenance assessment.`,
      `Robot: ${robot.name} (${robot.serialCode}), Model: ${robot.model}, Manufacturer: ${robot.manufacturer}`,
      `Department: ${robot.department}, Status: ${robot.status}, Runtime Hours: ${robot.runtimeHours}`,
      `Latest Sensor Telemetry: ${JSON.stringify(latest || { batteryPct: robot.batteryLevel, sensorHealthPct: robot.healthScore })}`,
      `Recent Sensor Trend (newest first): ${JSON.stringify(sensors.slice(0, 5))}`,
      `Fault History: ${JSON.stringify(faults.slice(0, 5))}`,
    ].join('\n');

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are a Principal Robotics Reliability & Predictive Maintenance AI Engineer. Evaluate multi-channel sensor telemetry (motor temperature, vibration mm/s, motor load, battery voltage/current, latency, runtime hours) and fault logs accurately and concisely.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              healthScore: { type: Type.NUMBER, description: 'Overall health score 0-100' },
              remainingUsefulLifeDays: { type: Type.INTEGER, description: 'Estimated remaining useful life in days before service' },
              batteryDegradationPct: { type: Type.NUMBER, description: 'Estimated battery degradation percentage 0-100' },
              failureProbabilityPct: { type: Type.NUMBER, description: '30-day failure probability percentage 0-100' },
              confidencePct: { type: Type.NUMBER, description: 'Model prediction confidence percentage 50-99.9' },
              riskLevel: { type: Type.STRING, description: 'One of LOW, MEDIUM, HIGH, CRITICAL' },
              anomalyDetected: { type: Type.BOOLEAN },
              rootCause: { type: Type.STRING, description: 'Concise root-cause diagnosis' },
              summary: { type: Type.STRING, description: 'Executive telemetry summary in 1-2 sentences' },
              recommendedAction: { type: Type.STRING, description: 'Primary immediate engineering action' },
              maintenanceSuggestions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3 concrete maintenance steps',
              },
            },
            required: [
              'healthScore',
              'remainingUsefulLifeDays',
              'batteryDegradationPct',
              'failureProbabilityPct',
              'confidencePct',
              'riskLevel',
              'anomalyDetected',
              'rootCause',
              'summary',
              'recommendedAction',
              'maintenanceSuggestions',
            ],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText) as {
        healthScore: number;
        remainingUsefulLifeDays: number;
        batteryDegradationPct: number;
        failureProbabilityPct: number;
        confidencePct: number;
        riskLevel: string;
        anomalyDetected: boolean;
        rootCause: string;
        summary: string;
        recommendedAction: string;
        maintenanceSuggestions: string[];
      };

      const validRiskLevels: RiskLevel[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
      const normalizedRisk = validRiskLevels.includes(parsed.riskLevel as RiskLevel)
        ? (parsed.riskLevel as RiskLevel)
        : 'MEDIUM';

      const created = fleetRepository.createPrediction({
        robotId: robot.id,
        healthScore: Math.min(100, Math.max(0, Number(parsed.healthScore.toFixed(1)))),
        remainingUsefulLifeDays: Math.max(1, Math.round(parsed.remainingUsefulLifeDays)),
        batteryDegradationPct: Math.min(100, Math.max(0, Number(parsed.batteryDegradationPct.toFixed(1)))),
        failureProbabilityPct: Math.min(100, Math.max(0, Number(parsed.failureProbabilityPct.toFixed(1)))),
        confidencePct: Math.min(99.9, Math.max(50, Number(parsed.confidencePct.toFixed(1)))),
        riskLevel: normalizedRisk,
        anomalyDetected: Boolean(parsed.anomalyDetected),
        rootCause: parsed.rootCause,
        summary: parsed.summary,
        recommendedAction: parsed.recommendedAction,
        maintenanceSuggestions: (parsed.maintenanceSuggestions || []).slice(0, 5),
      });

      if (normalizedRisk === 'CRITICAL' || normalizedRisk === 'HIGH') {
        fleetRepository.createNotification({
          robotId: robot.id,
          channel: 'IN_APP',
          severity: normalizedRisk === 'CRITICAL' ? 'CRITICAL' : 'WARNING',
          title: `AI Diagnostic Alert: ${robot.name}`,
          message: `${parsed.rootCause} — Failure probability ${created.failureProbabilityPct}%.`,
        });
      }

      auditRepository.create({
        actorUserId: actor.userId,
        actorEmail: actor.email,
        action: 'AI_PREDICTION_RUN',
        resourceType: 'ROBOT',
        resourceId: robot.id,
        ipAddress: actor.ipAddress,
        status: 'SUCCESS',
        details: `Gemini diagnostic completed: risk=${created.riskLevel}, RUL=${created.remainingUsefulLifeDays}d`,
      });

      return created;
    } catch (err) {
      if (err instanceof AppError) throw err;
      const msg = err instanceof Error ? err.message : 'Gemini AI diagnostic request failed';
      throw new AppError(`AI Diagnostic failed: ${msg}`, 502, 'GEMINI_UPSTREAM_ERROR');
    }
  },
};
