import { Router } from 'express';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { requireFeatureEnabled } from '../middleware/featureGate.js';
import {
  exportExpensesCsv,
  exportSalesCsv,
  getReportsSummary,
} from '../services/reports.service.js';

export const reportsRouter = Router();

reportsRouter.use(requireAuth);
reportsRouter.use(requireFeatureEnabled('reports'));

reportsRouter.get('/summary', requirePermission('reports:view'), async (req, res, next) => {
  try {
    const summary = await getReportsSummary(req.authUser!.stationId);
    res.status(200).json({ success: true, data: summary });
  } catch (error) {
    next(error);
  }
});

reportsRouter.get('/export/sales.csv', requirePermission('reports:export'), async (req, res, next) => {
  try {
    const csv = await exportSalesCsv(req.authUser!.stationId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="fuelflow_sales_report.csv"');
    res.status(200).send(csv);
  } catch (error) {
    next(error);
  }
});

reportsRouter.get(
  '/export/expenses.csv',
  requirePermission('reports:export'),
  async (req, res, next) => {
    try {
      const csv = await exportExpensesCsv(req.authUser!.stationId);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="fuelflow_expenses_report.csv"');
      res.status(200).send(csv);
    } catch (error) {
      next(error);
    }
  }
);
