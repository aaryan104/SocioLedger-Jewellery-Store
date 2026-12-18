from pydantic import BaseModel, Field

class OrderItemIn(BaseModel):
    product_id: str = Field(min_length=1, max_length=100)
    design_no: str = ""
    item_name: str = "Jewellery design"
    photo: str = ""
    net_weight: str = ""
    unit_price: float = 0
    quantity: int = Field(ge=1, le=50)

class OrderCreate(BaseModel):
    customer_name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=160)
    phone: str = Field(min_length=7, max_length=32)
    address: str = Field(min_length=8, max_length=1000)
    payment_method: str = Field(default="upi", max_length=40)
    items: list[OrderItemIn] = Field(min_length=1)

class PaymentVerifyIn(BaseModel):
    order_number: str = Field(min_length=3, max_length=64)
    payment_id: str = ""
    gateway_order_id: str = ""
    razorpay_signature: str = ""
    status: str = Field(default="paid", max_length=32)

class AdminLoginIn(BaseModel):
    username: str = Field(default="superadmin", min_length=2, max_length=64)
    passcode: str = Field(min_length=1, max_length=128)

class AdminUserCreateIn(BaseModel):
    username: str = Field(min_length=2, max_length=64)
    display_name: str = Field(min_length=2, max_length=120)
    role: str = Field(min_length=2, max_length=40)
    passcode: str = Field(min_length=4, max_length=128)
    is_active: bool = True

class AdminUserUpdateIn(BaseModel):
    display_name: str | None = Field(default=None, min_length=2, max_length=120)
    role: str | None = Field(default=None, min_length=2, max_length=40)
    passcode: str | None = Field(default=None, min_length=4, max_length=128)
    is_active: bool | None = None

class SettingsUpdateIn(BaseModel):
    settings: dict[str, str]

class OrderStatusPatchIn(BaseModel):
    status: str | None = None
    payment_status: str | None = None
