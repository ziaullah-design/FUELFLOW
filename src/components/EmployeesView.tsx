import React, { useEffect, useState } from 'react';
import { Users, UserPlus, Banknote, RefreshCw } from 'lucide-react';
import { employeesApi } from '../api/fuelflowApi';
import type { EmployeeApi, EmployeePaymentApi } from '../api/types';

interface EmployeesViewProps {
  canManage: boolean;
  onRefreshStation: () => Promise<void>;
}

export const EmployeesView: React.FC<EmployeesViewProps> = ({ canManage, onRefreshStation }) => {
  const [employees, setEmployees] = useState<EmployeeApi[]>([]);
  const [payments, setPayments] = useState<EmployeePaymentApi[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [designation, setDesignation] = useState('Pump Attendant');
  const [phone, setPhone] = useState('');
  const [cnic, setCnic] = useState('');
  const [monthlySalary, setMonthlySalary] = useState(30000);
  const [shiftPreference, setShiftPreference] = useState<'MORNING' | 'EVENING' | 'NIGHT'>('MORNING');

  const [payEmployeeId, setPayEmployeeId] = useState('');
  const [payType, setPayType] = useState<'SALARY' | 'ADVANCE'>('SALARY');
  const [payAmount, setPayAmount] = useState(15000);
  const [payNotes, setPayNotes] = useState('');
  const [recordAsShiftExpense, setRecordAsShiftExpense] = useState(true);

  const [submitting, setSubmitting] = useState(false);

  const loadEmployees = async () => {
    setLoading(true);
    setError(null);
    try {
      const [empList, payList] = await Promise.all([
        employeesApi.list(),
        employeesApi.listPayments(),
      ]);
      setEmployees(empList);
      setPayments(payList);
      if (!payEmployeeId && empList[0]) {
        setPayEmployeeId(empList[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load employees.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadEmployees();
  }, []);

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!fullName.trim() || !designation.trim() || !phone.trim()) {
      setError('Please enter full name, designation, and phone.');
      return;
    }

    setSubmitting(true);
    try {
      await employeesApi.create({
        fullName: fullName.trim(),
        designation: designation.trim(),
        phone: phone.trim(),
        cnic: cnic.trim() || undefined,
        monthlySalary,
        shiftPreference,
        joinedDate: new Date().toISOString().split('T')[0],
      });
      setFullName('');
      setPhone('');
      setCnic('');
      setNotice('Employee added to station directory.');
      await loadEmployees();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add employee.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const targetId = payEmployeeId || employees[0]?.id || '';
    if (!targetId || payAmount <= 0) {
      setError('Please select an employee and valid payment amount.');
      return;
    }

    setSubmitting(true);
    try {
      await employeesApi.recordPayment(targetId, {
        type: payType,
        amount: payAmount,
        paymentDate: new Date().toISOString().split('T')[0],
        notes: payNotes.trim() || undefined,
        recordAsShiftExpense,
      });
      setPayNotes('');
      setNotice('Employee payment recorded.');
      await loadEmployees();
      await onRefreshStation();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record employee payment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (emp: EmployeeApi) => {
    setError(null);
    try {
      await employeesApi.update(emp.id, { isActive: !emp.isActive });
      await loadEmployees();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update employee.');
    }
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-100 flex justify-between items-center">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Employee Management & Payroll</h2>
          <p className="text-xs text-gray-500 mt-0.5">Manage station attendants, shift preferences, salaries, and cash advances.</p>
        </div>
        <button
          onClick={() => void loadEmployees()}
          className="bg-gray-100 hover:bg-gray-200 text-gray-700 px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-xs font-semibold">
          {error}
        </div>
      )}
      {notice && (
        <div className="bg-green-50 border border-green-200 text-green-800 rounded-xl p-4 text-xs font-semibold">
          {notice}
        </div>
      )}

      {canManage && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-100">
            <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
              <UserPlus className="w-5 h-5 mr-2 text-blue-600" /> Add Station Employee
            </h3>
            <form onSubmit={handleCreateEmployee} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <input
                  type="text"
                  placeholder="Full Name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
                />
                <input
                  type="text"
                  placeholder="Designation"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  className="bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <input
                  type="text"
                  placeholder="Phone (e.g. 0300-...)"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
                />
                <input
                  type="text"
                  placeholder="CNIC (Optional)"
                  value={cnic}
                  onChange={(e) => setCnic(e.target.value)}
                  className="bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Monthly Salary (PKR)</label>
                  <input
                    type="number"
                    value={monthlySalary}
                    onChange={(e) => setMonthlySalary(Number(e.target.value))}
                    className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-bold text-gray-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Shift Preference</label>
                  <select
                    value={shiftPreference}
                    onChange={(e) => setShiftPreference(e.target.value as 'MORNING' | 'EVENING' | 'NIGHT')}
                    className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
                  >
                    <option value="MORNING">Morning</option>
                    <option value="EVENING">Evening</option>
                    <option value="NIGHT">Night</option>
                  </select>
                </div>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white py-2.5 rounded-xl text-sm font-semibold transition"
              >
                {submitting ? 'Saving...' : 'Add Employee'}
              </button>
            </form>
          </div>

          <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-100">
            <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
              <Banknote className="w-5 h-5 mr-2 text-green-600" /> Record Salary / Advance
            </h3>
            {employees.filter((e) => e.isActive).length === 0 ? (
              <p className="text-sm text-gray-500">Add an active employee first.</p>
            ) : (
              <form onSubmit={handleRecordPayment} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <select
                    value={payEmployeeId || employees[0]?.id || ''}
                    onChange={(e) => setPayEmployeeId(e.target.value)}
                    className="bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
                  >
                    {employees
                      .filter((e) => e.isActive)
                      .map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.fullName} ({e.designation})
                        </option>
                      ))}
                  </select>
                  <select
                    value={payType}
                    onChange={(e) => setPayType(e.target.value as 'SALARY' | 'ADVANCE')}
                    className="bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
                  >
                    <option value="SALARY">Salary</option>
                    <option value="ADVANCE">Advance</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <input
                    type="number"
                    placeholder="Amount (PKR)"
                    value={payAmount}
                    onChange={(e) => setPayAmount(Number(e.target.value))}
                    className="bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-bold text-gray-900"
                  />
                  <input
                    type="text"
                    placeholder="Notes"
                    value={payNotes}
                    onChange={(e) => setPayNotes(e.target.value)}
                    className="bg-gray-50 border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900"
                  />
                </div>
                <label className="flex items-center space-x-2 text-xs font-semibold text-gray-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={recordAsShiftExpense}
                    onChange={(e) => setRecordAsShiftExpense(e.target.checked)}
                    className="rounded border-gray-300 text-blue-600"
                  />
                  <span>Deduct from active open shift as SALARY expense</span>
                </label>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-[#2878D0] hover:bg-[#1E63B0] disabled:opacity-60 text-white py-2.5 rounded-xl text-sm font-semibold transition"
                >
                  {submitting ? 'Recording...' : 'Post Salary / Advance'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-100">
        <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
          <Users className="w-5 h-5 mr-2 text-blue-600" /> Staff Directory
        </h3>
        {loading ? (
          <p className="text-sm text-gray-500 py-6 text-center">Loading employees...</p>
        ) : employees.length === 0 ? (
          <p className="text-sm text-gray-500 py-6 text-center">No employees added yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-gray-600">
              <thead className="bg-gray-50 text-xs font-bold uppercase text-gray-500 border-b border-gray-200">
                <tr>
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Designation</th>
                  <th className="py-3 px-4">Phone</th>
                  <th className="py-3 px-4">Shift</th>
                  <th className="py-3 px-4">Salary (PKR)</th>
                  <th className="py-3 px-4">Status</th>
                  {canManage && <th className="py-3 px-4 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {employees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-gray-50">
                    <td className="py-3 px-4 font-bold text-gray-900">{emp.fullName}</td>
                    <td className="py-3 px-4">{emp.designation}</td>
                    <td className="py-3 px-4">{emp.phone}</td>
                    <td className="py-3 px-4">{emp.shiftPreference || '—'}</td>
                    <td className="py-3 px-4 font-bold text-gray-900">PKR {Number(emp.monthlySalary).toLocaleString()}</td>
                    <td className="py-3 px-4">
                      <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${emp.isActive ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-gray-200 text-gray-600'}`}>
                        {emp.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    {canManage && (
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => void handleToggleActive(emp)}
                          className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 transition"
                        >
                          {emp.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-100">
        <h3 className="text-lg font-bold text-gray-900 mb-4">Salary & Advance History</h3>
        {payments.length === 0 ? (
          <p className="text-sm text-gray-500 py-6 text-center">No salary or advance payments recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-gray-600">
              <thead className="bg-gray-50 text-xs font-bold uppercase text-gray-500 border-b border-gray-200">
                <tr>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Amount (PKR)</th>
                  <th className="py-3 px-4">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-gray-50">
                    <td className="py-3 px-4 font-bold text-gray-900">{p.paymentDate.split('T')[0]}</td>
                    <td className="py-3 px-4 font-semibold text-gray-900">{p.employee.fullName}</td>
                    <td className="py-3 px-4">
                      <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${p.type === 'SALARY' ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'}`}>
                        {p.type}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-bold text-gray-900">PKR {Number(p.amount).toLocaleString()}</td>
                    <td className="py-3 px-4 text-xs text-gray-500">{p.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
