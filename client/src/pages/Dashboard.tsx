import { useState, useMemo, useRef, useEffect, Fragment } from "react";
import { 
  Upload, 
  RefreshCw, 
  DollarSign, 
  ChevronDown, 
  ChevronRight, 
  Bot,
  Send,
  Plus,
  ArrowRight,
  X,
  Edit2,
  Check,
  ChevronLeft,
  ChevronRightIcon,
  Loader2
} from "lucide-react";
import Papa from "papaparse";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";

type Transaction = {
  id: string;
  date: string;
  description: string;
  category: string;
  amount: number;
};

type CategoryMapping = {
  id: string;
  originalCategory: string;
  mappedGroup: string;
};

type Settings = {
  id: string;
  income: number;
};

export default function Dashboard() {
  const queryClient = useQueryClient();

  const { data: serverTransactions = [], isLoading: txnLoading } = useQuery<Transaction[]>({
    queryKey: ["/api/transactions"],
  });

  const { data: serverMappings = [], isLoading: mappingsLoading } = useQuery<CategoryMapping[]>({
    queryKey: ["/api/category-mappings"],
  });

  const { data: serverSettings, isLoading: settingsLoading } = useQuery<Settings>({
    queryKey: ["/api/settings"],
  });

  const uploadTransactionsMutation = useMutation({
    mutationFn: async (txns: Omit<Transaction, "id">[]) => {
      await apiRequest("DELETE", "/api/transactions");
      const res = await apiRequest("POST", "/api/transactions", txns);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/transactions"] });
    },
  });

  const updateMappingsMutation = useMutation({
    mutationFn: async (mappings: { originalCategory: string; mappedGroup: string }[]) => {
      const res = await apiRequest("PUT", "/api/category-mappings", mappings);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/category-mappings"] });
    },
  });

  const updateIncomeMutation = useMutation({
    mutationFn: async (income: number) => {
      const res = await apiRequest("PATCH", "/api/settings", { income });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/settings"] });
    },
  });

  const income = serverSettings?.income ?? 5000;
  const transactions = serverTransactions;

  const categoryMapping = useMemo(() => {
    const map: Record<string, string> = {};
    serverMappings.forEach(m => {
      map[m.originalCategory] = m.mappedGroup;
    });
    return map;
  }, [serverMappings]);

  const setCategoryMapping = (updater: (prev: Record<string, string>) => Record<string, string>) => {
    const newMapping = updater(categoryMapping);
    const mappingsArray = Object.entries(newMapping).map(([originalCategory, mappedGroup]) => ({
      originalCategory,
      mappedGroup,
    }));
    updateMappingsMutation.mutate(mappingsArray);
  };

  const [incomeInput, setIncomeInput] = useState<number | null>(null);
  const displayIncome = incomeInput !== null ? incomeInput : income;

  const [dateFrom, setDateFrom] = useState<string>("2025-03-01");
  const [dateTo, setDateTo] = useState<string>("2025-03-31");

  const [editingGroup, setEditingGroup] = useState<string | null>(null);
  const [editingCategories, setEditingCategories] = useState<string[]>([]);
  const [isAddingGroup, setIsAddingGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupCategories, setNewGroupCategories] = useState<string[]>([]);
  
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);

  const [leftWidth, setLeftWidth] = useState(320);
  const [rightWidth, setRightWidth] = useState(320);

  const [isLoggedIn, setIsLoggedIn] = useState(false);

  const startDragLeft = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.pageX;
    const startWidth = leftWidth;
    const onMouseMove = (moveEvent: MouseEvent) => {
      const newWidth = Math.max(240, Math.min(600, startWidth + (moveEvent.pageX - startX)));
      setLeftWidth(newWidth);
    };
    const onMouseUp = () => {
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
      document.body.style.cursor = 'default';
    };
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
    document.body.style.cursor = 'col-resize';
  };

  const startDragRight = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.pageX;
    const startWidth = rightWidth;
    const onMouseMove = (moveEvent: MouseEvent) => {
      const newWidth = Math.max(240, Math.min(600, startWidth - (moveEvent.pageX - startX)));
      setRightWidth(newWidth);
    };
    const onMouseUp = () => {
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
      document.body.style.cursor = 'default';
    };
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
    document.body.style.cursor = 'col-resize';
  };
  
  const [messages, setMessages] = useState<{role: 'ai' | 'user', text: string}[]>([]);
  const [chatInput, setChatInput] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (transactions.length > 0) {
      generateInsights(transactions, income);
    }
  }, [transactions.length, income]);

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const parsedData = results.data.map((row: any) => {
          const keys = Object.keys(row);
          const getVal = (possibleKeys: string[]) => {
            const key = keys.find(k => possibleKeys.some(pk => k.toLowerCase().includes(pk)));
            return key ? row[key] : "";
          };

          const amountStr = getVal(["amount", "cost", "price", "debit", "credit"]);
          let amount = parseFloat(amountStr.replace(/[^0-9.-]+/g,""));
          if (isNaN(amount)) amount = 0;
          amount = Math.abs(amount);

          const category = getVal(["category", "type"]) || "Uncategorized";
          const description = getVal(["description", "name", "merchant", "payee"]) || "Unknown";
          const date = getVal(["date", "time", "posted"]) || "Unknown Date";

          return { date, description, category, amount };
        });
        
        uploadTransactionsMutation.mutate(parsedData, {
          onSuccess: () => {
            const newCategories = [...new Set(parsedData.map(t => t.category))];
            const updatedMapping = { ...categoryMapping };
            newCategories.forEach(cat => {
              if (!updatedMapping[cat]) {
                updatedMapping[cat] = cat;
              }
            });
            const mappingsArray = Object.entries(updatedMapping).map(([originalCategory, mappedGroup]) => ({
              originalCategory,
              mappedGroup,
            }));
            updateMappingsMutation.mutate(mappingsArray);
            generateInsights(parsedData as any, income);
          }
        });
      }
    });
    event.target.value = "";
  };

  const handleRunAnalysis = () => {
    generateInsights(transactions, income);
  };

  const generateInsights = (txns: Transaction[] | Omit<Transaction, "id">[], currentIncome: number) => {
    const totalExpenses = txns.reduce((sum, t) => sum + t.amount, 0);
    const available = currentIncome - totalExpenses;
    
    let aiMessage = "";
    if (available < 0) {
      aiMessage = `Your total expenses ($${totalExpenses.toFixed(2)}) exceed your monthly income ($${currentIncome.toFixed(2)}). You have a deficit of $${Math.abs(available).toFixed(2)}. \n\n**Debt Strategy:** Consider the **Avalanche Method** (paying off highest interest debt first) or **Snowball Method** (paying smallest balances first for quick wins) to manage this. Let's look for categories where you can cut back.`;
    } else if (available > 0) {
      aiMessage = `Great job! You have $${available.toFixed(2)} left over this month. \n\n**Investment Strategy:** Consider putting this surplus into a High-Yield Savings Account (HYSA) to build your emergency fund, or investing in low-cost index funds if your emergency fund is secure.`;
    } else {
      aiMessage = `You broke exactly even this month. It's a good time to review your "wants" vs "needs" to try and build a small savings buffer next month.`;
    }

    setMessages([{ role: 'ai', text: aiMessage }]);
  };

  const filteredTransactions = useMemo(() => {
    return transactions.filter(t => {
      const txnDate = t.date;
      return txnDate >= dateFrom && txnDate <= dateTo;
    });
  }, [transactions, dateFrom, dateTo]);

  const { summaryData, pivotData, totalExpenses, categoryToGroup } = useMemo(() => {
    const pivot: Record<string, { total: number; items: Transaction[] }> = {};
    const summary: Record<string, number> = {};
    const catToGroup: Record<string, string> = {};
    let totalExp = 0;

    filteredTransactions.forEach(t => {
      if (!pivot[t.category]) {
        pivot[t.category] = { total: 0, items: [] };
      }
      pivot[t.category].items.push(t);
      pivot[t.category].total += t.amount;

      const groupName = categoryMapping[t.category] || t.category;
      catToGroup[t.category] = groupName;
      if (!summary[groupName]) {
        summary[groupName] = 0;
      }
      summary[groupName] += t.amount;
      totalExp += t.amount;
    });

    return { 
      summaryData: Object.entries(summary).sort((a, b) => b[1] - a[1]), 
      pivotData: Object.entries(pivot).sort((a, b) => b[1].total - a[1].total),
      totalExpenses: totalExp,
      categoryToGroup: catToGroup
    };
  }, [filteredTransactions, categoryMapping]);

  const availableAmount = income - totalExpenses;

  const PivotRow = ({ category, data }: { category: string, data: { total: number, items: Transaction[] } }) => {
    const [expanded, setExpanded] = useState(false);
    return (
      <div className="border rounded-md mb-2 overflow-hidden bg-card" data-testid={`pivot-row-${category}`}>
        <button 
          onClick={() => setExpanded(!expanded)}
          className="w-full flex items-center justify-between p-3 bg-secondary/30 hover:bg-secondary/50 transition-colors"
          data-testid={`button-expand-${category}`}
        >
          <div className="flex items-center gap-2 font-medium">
            {expanded ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
            {category}
            <Badge variant="secondary" className="ml-2 text-xs font-normal">{data.items.length}</Badge>
          </div>
          <div className="font-semibold">${data.total.toFixed(2)}</div>
        </button>
        {expanded && (
          <div className="p-0 border-t">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-muted-foreground">
                <tr>
                  <th className="text-left py-2 px-4 font-medium">Date</th>
                  <th className="text-left py-2 px-4 font-medium">Description</th>
                  <th className="text-right py-2 px-4 font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map(item => (
                  <tr key={item.id} className="border-t border-border/50 hover:bg-muted/20" data-testid={`row-transaction-${item.id}`}>
                    <td className="py-2 px-4 whitespace-nowrap text-muted-foreground">{item.date}</td>
                    <td className="py-2 px-4 truncate max-w-[200px]">{item.description}</td>
                    <td className="py-2 px-4 text-right">${item.amount.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  };

  const isLoading = txnLoading || mappingsLoading || settingsLoading;

  return (
    <div className="flex flex-col h-screen bg-background text-foreground overflow-hidden">
      <div className="h-14 border-b bg-card flex items-center justify-between px-6 shrink-0 z-20">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center text-primary-foreground">
            <DollarSign className="w-5 h-5" />
          </div>
          <h1 className="text-xl font-bold tracking-tight" data-testid="text-app-title">FinDash</h1>
        </div>
        <div className="flex items-center gap-2">
          {isLoggedIn ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex items-center gap-2 hover:bg-muted p-1 rounded-full pr-3 transition-colors focus:outline-none" data-testid="button-user-menu">
                  <span className="text-sm font-medium ml-2">John Doe</span>
                  <div className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center text-secondary-foreground font-medium">
                    JD
                  </div>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuLabel>My Account</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem data-testid="button-edit-profile">
                  <Edit2 className="w-4 h-4 mr-2" />
                  <span>Edit Profile</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setIsLoggedIn(false)} className="text-destructive focus:text-destructive" data-testid="button-sign-out">
                  <span>Sign Out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button size="sm" onClick={() => setIsLoggedIn(true)} data-testid="button-login">
              Login
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
      {!leftCollapsed && (
      <div 
        className="border-r bg-card flex flex-col shadow-sm z-10 shrink-0 relative"
        style={{ width: leftWidth }}
      >
        <div
          className="absolute -right-1 top-0 bottom-0 w-2 cursor-col-resize hover:bg-primary/20 transition-colors z-20"
          onMouseDown={startDragLeft}
        />
        <div className="p-6 flex-1 flex flex-col gap-6">
          <div className="space-y-3">
            <div className="space-y-2">
              <label className="text-sm font-medium">Monthly Income</label>
              <div className="relative">
                <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input 
                  type="number" 
                  value={displayIncome} 
                  onChange={(e) => setIncomeInput(Number(e.target.value))}
                  onBlur={() => {
                    if (incomeInput !== null && incomeInput !== income) {
                      updateIncomeMutation.mutate(incomeInput);
                    }
                    setIncomeInput(null);
                  }}
                  className="pl-9"
                  data-testid="input-income"
                />
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <label className="text-sm font-medium">Statement (CSV)</label>
              <input 
                type="file" 
                accept=".csv" 
                ref={fileInputRef} 
                className="hidden" 
                onChange={handleFileUpload}
                data-testid="input-csv-upload"
              />
              <Button 
                variant="outline" 
                className="w-full flex items-center justify-start gap-2"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadTransactionsMutation.isPending}
                data-testid="button-upload-csv"
              >
                {uploadTransactionsMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4" />
                )}
                Upload Transactions
              </Button>
            </div>

            <Separator />

            <div className="space-y-3">
              <div className="space-y-2">
                <label className="text-sm font-medium">From</label>
                <Input 
                  type="date" 
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  data-testid="input-date-from"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">To</label>
                <Input 
                  type="date" 
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  data-testid="input-date-to"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="p-4 border-t bg-secondary/20">
          <Button className="w-full gap-2" onClick={handleRunAnalysis} data-testid="button-run-analysis">
            <RefreshCw className="w-4 h-4" />
            Run Analysis
          </Button>
        </div>
      </div>
      )}

      {!leftCollapsed && (
        <button 
          onClick={() => setLeftCollapsed(true)}
          className="w-8 hover:bg-secondary flex items-center justify-center border-r text-muted-foreground hover:text-foreground transition-colors"
          title="Hide left panel"
          data-testid="button-collapse-left"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      )}

      {leftCollapsed && (
        <button 
          onClick={() => setLeftCollapsed(false)}
          className="w-8 hover:bg-secondary flex items-center justify-center border-r text-muted-foreground hover:text-foreground transition-colors"
          title="Show left panel"
          data-testid="button-expand-left"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      )}

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-slate-50/50">
        {isLoading ? (
          <div className="flex-1 flex items-center justify-center">
            <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
          </div>
        ) : (
        <ScrollArea className="flex-1 p-8">
          <div className="max-w-4xl mx-auto space-y-8">
            
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-2 sm:gap-4">
              <Card>
                <CardContent className="p-3 sm:p-6 min-w-0">
                  <p className="fluid-sm font-medium text-muted-foreground mb-1">Monthly Income</p>
                  <p className="fluid-lg font-bold break-words" data-testid="text-income">${income.toFixed(2)}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3 sm:p-6 min-w-0">
                  <p className="fluid-sm font-medium text-muted-foreground mb-1">Total Expenses</p>
                  <p className="fluid-lg font-bold break-words" data-testid="text-expenses">${totalExpenses.toFixed(2)}</p>
                </CardContent>
              </Card>
              <Card className={availableAmount >= 0 ? "bg-emerald-50 border-emerald-200" : "bg-red-50 border-red-200"}>
                <CardContent className="p-3 sm:p-6 min-w-0">
                  <p className={`fluid-sm font-medium mb-1 ${availableAmount >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                    {availableAmount >= 0 ? "Savings" : "Deficit"}
                  </p>
                  <p className={`fluid-lg font-bold break-words ${availableAmount >= 0 ? "text-emerald-700" : "text-red-700"}`} data-testid="text-savings">
                    ${Math.abs(availableAmount).toFixed(2)}
                  </p>
                </CardContent>
              </Card>
            </div>

            <div>
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="fluid-h2 font-semibold tracking-tight">Summary Overview</h2>
                  <p className="fluid-sm text-muted-foreground">Click any row to edit which categories belong to that group.</p>
                  <p className="fluid-sm text-muted-foreground mt-1">{dateFrom} to {dateTo}</p>
                </div>
                <Button 
                  size="sm" 
                  onClick={() => {
                    setIsAddingGroup(true);
                    setNewGroupName("");
                    setNewGroupCategories([]);
                  }}
                  className="gap-2"
                  data-testid="button-add-group"
                >
                  <Plus className="w-4 h-4" />
                  Add Group
                </Button>
              </div>
              <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-secondary/50 border-b">
                      <tr>
                        <th className="py-3 px-4 text-left font-semibold">Category</th>
                        <th className="py-3 px-4 text-right font-semibold">Total Amount</th>
                        <th className="py-3 px-4 text-right font-semibold">% of Income</th>
                        <th className="py-3 px-4 w-12"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {summaryData.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-8 text-center text-muted-foreground">No data available</td>
                        </tr>
                      ) : (
                        <>
                          {summaryData.map(([group, amount]) => {
                            return (
                              <Fragment key={group}>
                                <tr 
                                  className="hover:bg-muted/30 transition-colors group/row"
                                  data-testid={`row-summary-${group}`}
                                >
                                  <td className="py-3 px-4 font-medium">{group}</td>
                                  <td className="py-3 px-4 text-right">${amount.toFixed(2)}</td>
                                  <td className="py-3 px-4 text-right text-muted-foreground">
                                    {((amount / income) * 100).toFixed(1)}%
                                  </td>
                                  <td className="py-3 px-4 text-center">
                                    <div className="flex items-center justify-center gap-1">
                                      <Button 
                                        variant="ghost" 
                                        size="icon" 
                                        className="h-6 w-6 opacity-0 group-hover/row:opacity-100 text-muted-foreground hover:text-primary transition-opacity"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setEditingGroup(group);
                                          const catsInGroup = Object.entries(categoryMapping)
                                            .filter(([_, g]) => g === group)
                                            .map(([c, _]) => c);
                                          setEditingCategories(catsInGroup);
                                        }}
                                        title="Edit category"
                                        data-testid={`button-edit-${group}`}
                                      >
                                        <Edit2 className="h-4 w-4" />
                                      </Button>
                                      <Button 
                                        variant="ghost" 
                                        size="icon" 
                                        className="h-6 w-6 opacity-0 group-hover/row:opacity-100 text-muted-foreground hover:text-destructive transition-opacity"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setCategoryMapping(prev => {
                                            const newMapping = { ...prev };
                                            Object.keys(newMapping).forEach(key => {
                                              if (newMapping[key] === group) {
                                                delete newMapping[key];
                                              }
                                            });
                                            return newMapping;
                                          });
                                        }}
                                        title="Remove category"
                                        data-testid={`button-delete-${group}`}
                                      >
                                        <X className="h-4 w-4" />
                                      </Button>
                                    </div>
                                  </td>
                                </tr>
                                {editingGroup === group && (
                                  <tr className="bg-primary/5 border-b">
                                    <td className="py-3 px-4" colSpan={4}>
                                      <div className="flex flex-col gap-3">
                                        <div className="space-y-2 py-2">
                                          <p className="text-xs text-muted-foreground mb-2">Select items for {group}:</p>
                                          <div className="flex flex-wrap gap-2">
                                            {pivotData.map(([cat]) => (
                                              <label key={cat} className="flex items-center gap-2 bg-background/50 p-1.5 px-3 rounded-md border shadow-sm cursor-pointer hover:bg-background transition-colors">
                                                <input 
                                                  type="checkbox"
                                                  checked={editingCategories.includes(cat)}
                                                  onChange={(e) => {
                                                    if (e.target.checked) {
                                                      setEditingCategories(prev => [...prev, cat]);
                                                    } else {
                                                      setEditingCategories(prev => prev.filter(c => c !== cat));
                                                    }
                                                  }}
                                                  className="w-3.5 h-3.5"
                                                />
                                                <span className="text-sm">{cat}</span>
                                              </label>
                                            ))}
                                          </div>
                                        </div>
                                        <div className="flex gap-2">
                                          <Button 
                                            size="sm" 
                                            onClick={() => {
                                              setCategoryMapping(prev => {
                                                const newMapping = { ...prev };
                                                Object.keys(newMapping).forEach(key => {
                                                  if (newMapping[key] === group) {
                                                    delete newMapping[key];
                                                  }
                                                });
                                                editingCategories.forEach(cat => {
                                                  newMapping[cat] = group;
                                                });
                                                return newMapping;
                                              });
                                              setEditingGroup(null);
                                              setEditingCategories([]);
                                            }}
                                            data-testid="button-save-edit"
                                          >
                                            Save Changes
                                          </Button>
                                          <Button 
                                            size="sm" 
                                            variant="outline" 
                                            onClick={() => {
                                              setEditingGroup(null);
                                              setEditingCategories([]);
                                            }}
                                            data-testid="button-cancel-edit"
                                          >
                                            Cancel
                                          </Button>
                                        </div>
                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </Fragment>
                            );
                          })}
                          {isAddingGroup && (
                            <tr className="bg-primary/10">
                              <td className="py-3 px-4" colSpan={4}>
                                <div className="flex flex-col gap-3">
                                  <Input 
                                    value={newGroupName}
                                    onChange={(e) => setNewGroupName(e.target.value)}
                                    placeholder="New Category Name"
                                    className="h-8 text-sm max-w-xs"
                                    autoFocus
                                    data-testid="input-new-group-name"
                                  />
                                  <div className="space-y-2 py-2">
                                    <p className="text-xs text-muted-foreground mb-2">Select items for this category:</p>
                                    <div className="flex flex-wrap gap-2">
                                      {pivotData.map(([cat]) => (
                                        <label key={cat} className="flex items-center gap-2 bg-background/50 p-1.5 px-3 rounded-md border shadow-sm cursor-pointer hover:bg-background transition-colors">
                                          <input 
                                            type="checkbox"
                                            checked={newGroupCategories.includes(cat)}
                                            onChange={(e) => {
                                              if (e.target.checked) {
                                                setNewGroupCategories(prev => [...prev, cat]);
                                              } else {
                                                setNewGroupCategories(prev => prev.filter(c => c !== cat));
                                              }
                                            }}
                                            className="w-3.5 h-3.5"
                                          />
                                          <span className="text-sm">{cat}</span>
                                        </label>
                                      ))}
                                    </div>
                                  </div>
                                  <div className="flex gap-2">
                                    <Button 
                                      size="sm" 
                                      onClick={() => {
                                        if (newGroupName.trim()) {
                                          setCategoryMapping(prev => ({
                                            ...prev,
                                            ...Object.fromEntries(newGroupCategories.map(cat => [cat, newGroupName.trim()]))
                                          }));
                                        }
                                        setIsAddingGroup(false);
                                        setNewGroupName("");
                                        setNewGroupCategories([]);
                                      }}
                                      data-testid="button-save-new-group"
                                    >
                                      Save Category
                                    </Button>
                                    <Button 
                                      size="sm" 
                                      variant="outline" 
                                      onClick={() => {
                                        setIsAddingGroup(false);
                                        setNewGroupName("");
                                        setNewGroupCategories([]);
                                      }}
                                      data-testid="button-cancel-new-group"
                                    >
                                      Cancel
                                    </Button>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                          <tr className="bg-primary/5 font-semibold">
                            <td className="py-3 px-4">Savings</td>
                            <td className={`py-3 px-4 text-right ${availableAmount >= 0 ? "text-emerald-600" : "text-red-600"}`}>
                              ${availableAmount.toFixed(2)}
                            </td>
                            <td className="py-3 px-4 text-right">
                              {((availableAmount / income) * 100).toFixed(1)}%
                            </td>
                            <td className="py-3 px-4"></td>
                          </tr>
                        </>
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>

            <div>
               <div className="mb-4">
                <h2 className="fluid-h2 font-semibold tracking-tight">Detailed Breakdown</h2>
                <p className="fluid-sm text-muted-foreground">Expand categories to see individual transactions.</p>
              </div>
              
              {pivotData.length === 0 ? (
                <Card className="border-dashed shadow-none bg-transparent">
                  <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                    <div className="w-12 h-12 rounded-full bg-secondary flex items-center justify-center mb-4">
                      <Plus className="w-6 h-6 text-muted-foreground" />
                    </div>
                    <h3 className="text-lg font-medium mb-1">No Transactions Yet</h3>
                    <p className="text-sm text-muted-foreground max-w-sm mb-4">
                      Upload your bank or credit card CSV statement using the left panel to populate your breakdown.
                    </p>
                    <Button variant="outline" onClick={() => fileInputRef.current?.click()} data-testid="button-upload-csv-empty">
                      Upload CSV
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-1">
                  {pivotData.map(([category, data]) => (
                    <PivotRow key={category} category={category} data={data} />
                  ))}
                </div>
              )}
            </div>

          </div>
        </ScrollArea>
        )}
      </div>

      {!rightCollapsed && (
        <button 
          onClick={() => setRightCollapsed(true)}
          className="w-8 hover:bg-secondary flex items-center justify-center border-l text-muted-foreground hover:text-foreground transition-colors"
          title="Hide right panel"
          data-testid="button-collapse-right"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      )}

      {rightCollapsed && (
        <button 
          onClick={() => setRightCollapsed(false)}
          className="w-8 hover:bg-secondary flex items-center justify-center border-l text-muted-foreground hover:text-foreground transition-colors"
          title="Show right panel"
          data-testid="button-expand-right"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      )}

      {!rightCollapsed && (
      <div 
        className="border-l bg-card flex flex-col shadow-sm z-10 shrink-0 relative"
        style={{ width: rightWidth }}
      >
        <div
          className="absolute -left-1 top-0 bottom-0 w-2 cursor-col-resize hover:bg-primary/20 transition-colors z-20"
          onMouseDown={startDragRight}
        />
        <div className="p-4 border-b flex items-center gap-2 bg-primary/5">
          <Bot className="w-5 h-5 text-primary" />
          <h2 className="font-semibold">Financial Assistant</h2>
        </div>
        
        <ScrollArea className="flex-1 p-4">
          <div className="space-y-4">
            {messages.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`} data-testid={`chat-message-${i}`}>
                <div className={`max-w-[85%] rounded-2xl p-3 text-sm shadow-sm ${
                  msg.role === 'user' 
                    ? 'bg-primary text-primary-foreground rounded-tr-none' 
                    : 'bg-secondary text-secondary-foreground rounded-tl-none border'
                }`}>
                  {msg.text.split('\n').map((line, j) => (
                    <span key={j}>
                      {line.startsWith('**') ? <strong>{line.replace(/\*\*/g, '')}</strong> : line}
                      <br/>
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>

        <div className="p-4 border-t bg-background">
          <form 
            className="flex relative"
            onSubmit={(e) => {
              e.preventDefault();
              if (!chatInput.trim()) return;
              setMessages(prev => [...prev, { role: 'user', text: chatInput }]);
              setChatInput("");
              setTimeout(() => {
                setMessages(prev => [...prev, { role: 'ai', text: "I'm a mock AI in this prototype. But I would analyze your specific query against your recent CSV data!" }]);
              }, 600);
            }}
          >
            <Input 
              value={chatInput}
              onChange={e => setChatInput(e.target.value)}
              placeholder="Ask about your spending..." 
              className="pr-10 rounded-full"
              data-testid="input-chat"
            />
            <Button 
              type="submit" 
              size="icon" 
              variant="ghost" 
              className="absolute right-1 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full text-muted-foreground hover:text-primary"
              data-testid="button-send-chat"
            >
              <Send className="w-4 h-4" />
            </Button>
          </form>
        </div>
      </div>
      )}
      
      </div>
    </div>
  );
}
